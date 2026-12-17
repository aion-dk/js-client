import { expect } from "chai";
import ContestSelectionValidator from "../../lib/validators/contestSelectionValidator";
import { ContestContent, SelectionPile } from "../../lib/av_client/types";

const contest: ContestContent = {
  reference: "contest",
  title: { en: "Contest" },
  resultType: { name: "does not matter" },
  markingType: {
    minMarks: 1,
    maxMarks: 1,
    blankSubmission: "active_choice",
    encoding: { codeSize: 1, maxSize: 1, cryptogramCount: 1 },
  },
  options: [
    { reference: "a", code: 1, title: { en: "a" } },
    { reference: "b", code: 2, title: { en: "b" } },
  ],
};

const pile = (multiplier: number, ...references: string[]): SelectionPile => ({
  multiplier,
  optionSelections: references.map((reference) => ({ reference })),
});

const rows: { name: string; piles: SelectionPile[]; errors: string[]; complete: boolean }[] = [
  { name: "all weight in one pile", piles: [pile(2, "a")], errors: [], complete: true },
  {
    name: "weight split over piles",
    piles: [pile(1, "a"), pile(1, "b")],
    errors: [],
    complete: true,
  },
  { name: "weight not fully used", piles: [pile(1, "a")], errors: [], complete: false },
  {
    name: "an incomplete pile",
    piles: [pile(1, "a"), pile(1)],
    errors: ["A selection is not complete"],
    complete: false,
  },
  {
    name: "an invalid pile",
    piles: [pile(2, "a", "b")],
    errors: ["too_many", "A selection is not complete"],
    complete: false,
  },
];

describe("ContestSelectionValidator", () => {
  const validator = new ContestSelectionValidator({ contest, voterWeight: 2 });

  rows.forEach(({ name, piles, errors, complete }) => {
    it(name, () => {
      const contestSelection = { reference: contest.reference, piles };
      expect(validator.validate(contestSelection).map((e) => e.message)).to.deep.equal(errors);
      expect(validator.isComplete(contestSelection)).to.equal(complete);
    });
  });

  it("passes self vote prevention on to each pile", () => {
    const validator = new ContestSelectionValidator({
      contest,
      voterWeight: 1,
      selfVotePrevention: true,
      voterIdentifier: "a",
    });
    const errors = validator
      .validate({ reference: contest.reference, piles: [pile(1, "a")] })
      .map((e) => e.message);
    expect(errors).to.deep.equal(["self_vote", "A selection is not complete"]);
  });
});
