import { ContestContent, OptionSelection, OptionContent } from "../av_client/types";

function votesPerOption(optionSelections: Array<OptionSelection>): number[] {
  const counts = new Map<string, number>();

  for (const selection of optionSelections) {
    counts.set(selection.reference, (counts.get(selection.reference) ?? 0) + 1);
  }

  return [...counts.values()];
}

function choicesExceedCredits(
  optionSelections: Array<OptionSelection>,
  credits: number = 0,
): boolean {
  const usedCredits = votesPerOption(optionSelections).reduce(
    (sum, count) => sum + count * count,
    0,
  );
  return usedCredits > credits;
}

function exceedsVotesPerOption(
  optionSelections: Array<OptionSelection>,
  votesAllowedPerOption?: number,
): boolean {
  if (!votesAllowedPerOption) return false;
  return votesPerOption(optionSelections).some((count) => count > votesAllowedPerOption);
}

function tooManySelections(
  optionSelections: Array<OptionSelection>,
  contest: ContestContent,
): boolean {
  return optionSelections.length > contest.markingType.maxMarks;
}

function withinBounds(
  optionSelections: Array<OptionSelection>,
  contest: ContestContent,
  isBlank?: boolean,
  isExclusive?: boolean,
): boolean {
  const calculatedMinMarks = !isBlank && isExclusive ? 1 : contest.markingType.minMarks;
  return (
    calculatedMinMarks <= optionSelections.length && !tooManySelections(optionSelections, contest)
  );
}

function writeInNotPresent(optionSelection: OptionSelection): boolean {
  return !optionSelection.text || new Blob([optionSelection.text]).size === 0;
}

function writeInTooLong(optionSelection: OptionSelection, optionContent: OptionContent): boolean {
  const textByteSize = new Blob([optionSelection.text as string]).size;
  return Number(optionContent.writeIn?.maxSize || 0) < textByteSize;
}

function writeInContentNotSupported(optionSelection: OptionSelection): boolean {
  /**
   * \p{L} - All letters from any language
   * \p{N} - Numbers
   * \p{Z} - Whitespace separators
   * ,.?!  - Any extra symbols we want to accept
   */
  const regexp = /[^\p{L}\p{N}\p{Z},.'‘’()?!@€£¥\n-]/gu;
  return regexp.test(optionSelection.text as string);
}

function writeInEmpty(optionSelection: OptionSelection): boolean {
  return !(optionSelection.text as string).trim().length;
}

export {
  choicesExceedCredits,
  exceedsVotesPerOption,
  tooManySelections,
  withinBounds,
  writeInNotPresent,
  writeInTooLong,
  writeInContentNotSupported,
  writeInEmpty,
};
