import {
  BallotConfig,
  BallotSelection,
  ContestSelection,
  OptionSelection,
  ContestConfig,
  ContestConfigMap,
  OptionContent,
  VotingRoundConfig,
  SelectionPile,
  MarkingType,
} from "./types";
import {
  withinBounds,
  writeInNotPresent,
  writeInEmpty,
  writeInTooLong,
  writeInContentNotSupported,
  choicesExceedCredits,
  exceedsVotesPerOption,
} from "../av_client/validation_helpers";
import { flattenOptions } from "./flatten_options";
import { CorruptSelectionError } from "./errors";

export function validateBallotSelection(
  ballotConfig: BallotConfig,
  contestConfigs: ContestConfigMap,
  ballotSelection: BallotSelection,
  votingRoundConfig: VotingRoundConfig,
  weight: number,
) {
  if (ballotConfig.content.reference !== ballotSelection.reference) {
    throw new CorruptSelectionError("Ballot selection does not match ballot config");
  }

  validateContestsMatching(ballotConfig, ballotSelection, votingRoundConfig);

  ballotSelection.contestSelections.forEach((contestSelection) => {
    const contestConfig = getContestConfig(contestConfigs, contestSelection);
    validateContestSelection(contestConfig, contestSelection, weight);
  });
}

export function validateContestSelection(
  contestConfig: ContestConfig,
  contestSelection: ContestSelection,
  weight: number,
) {
  if (contestConfig.content.reference !== contestSelection.reference) {
    throw new CorruptSelectionError("Contest selection is not matching contest config");
  }

  const { markingType, options } = contestConfig.content;

  // Validate maxPiles allowed
  if (markingType.maxPiles && contestSelection.piles.length > markingType.maxPiles) {
    throw new CorruptSelectionError("Weight is distributed more than allowed.");
  }

  // Validate weight versus pile multipliers
  if (weight < contestSelection.piles.reduce((sum, pile) => sum + pile.multiplier, 0)) {
    throw new CorruptSelectionError("Selection sum is larger than voting weight.");
  }

  contestSelection.piles.forEach((pile) =>
    validateSelectionPile(pile, markingType, options, contestConfig),
  );
}

function validateSelectionPile(
  pile: SelectionPile,
  markingType: MarkingType,
  options: OptionContent[],
  contestConfig: ContestConfig,
) {
  const isBlank = pile.optionSelections.length === 0;

  const getOption = makeGetOption(options);

  // Validate blankSubmission
  if (isBlank && markingType.blankSubmission === "disabled") {
    throw new CorruptSelectionError("Blank submissions are not allowed in this contest");
  }

  const exceedsCredits =
    Boolean(markingType.quadraticVoting) &&
    choicesExceedCredits(pile.optionSelections, markingType.quadraticVotingVoiceCredits);
  const tooManyDuplicates = exceedsVotesPerOption(
    pile.optionSelections,
    markingType.votesAllowedPerOption,
  );

  pile.optionSelections.forEach((optionSelection) => {
    const option = getOption(optionSelection);

    // Validate that mark count is within bounds
    const isExlusive = Boolean(pile.optionSelections?.length && option?.exclusive);

    if (
      !isBlank &&
      !withinBounds(pile.optionSelections, contestConfig.content, isBlank, isExlusive)
    ) {
      throw new CorruptSelectionError(
        "Contest selection does not contain a valid amount of option selections",
      );
    }

    if (exceedsCredits) {
      throw new CorruptSelectionError(
        "Contest selection exceeds the quadratic voting credits limit",
      );
    }

    if (tooManyDuplicates) {
      throw new CorruptSelectionError("Option selected more times than allowed");
    }

    if (option.writeIn) {
      if (writeInNotPresent(optionSelection))
        throw new CorruptSelectionError("Expected write in text missing for option selection");
      if (writeInTooLong(optionSelection, option))
        throw new CorruptSelectionError("Max size exceeded for write in text");
      if (writeInContentNotSupported(optionSelection))
        throw new CorruptSelectionError("Invalid characters on write-in");
      if (writeInEmpty(optionSelection))
        throw new CorruptSelectionError("Write-in cannot be empty");
    }
  });
}

function getContestConfig(contestConfigs: ContestConfigMap, contestSelection: ContestSelection) {
  const contestConfig = contestConfigs[contestSelection.reference];
  if (contestConfig) return contestConfig;
  throw new CorruptSelectionError("Contest config not found");
}

function validateContestsMatching(
  ballotConfig: BallotConfig,
  ballotSelection: BallotSelection,
  votingRoundConfig: VotingRoundConfig,
) {
  const availableContests = votingRoundConfig.content.contestReferences.filter((value) =>
    ballotConfig.content.contestReferences.includes(value),
  );
  const selectedContests = ballotSelection.contestSelections.map((cs) => cs.reference);

  if (!containsSameStrings(availableContests, selectedContests)) {
    throw new CorruptSelectionError(
      "Contest selections do not match the contests allowed by the ballot or voting round",
    );
  }
}

function makeGetOption(options: OptionContent[]) {
  const flatOptions = flattenOptions(options);
  const referenceMap = Object.fromEntries(flatOptions.map((o) => [o.reference, o]));

  return (optionSelection: OptionSelection) => {
    const option = referenceMap[optionSelection.reference];
    if (option) return option;
    throw new CorruptSelectionError("Option config not found");
  };
}

function containsSameStrings(array1: string[], array2: string[]) {
  const cloned1 = [...array1];
  const cloned2 = [...array2];

  cloned1.sort((a, b) => a.localeCompare(b));
  cloned2.sort((a, b) => a.localeCompare(b));

  return JSON.stringify(cloned1) === JSON.stringify(cloned2);
}
