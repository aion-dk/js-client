import { expect } from "chai";
import BelgiumBallotValidator from "../../lib/validators/belgiumBallotValidator";
import { ContestContent, OptionContent } from "../../lib/av_client/types";

const option = (reference: string, children?: OptionContent[]): OptionContent => ({
  reference,
  code: 1,
  title: { en: reference },
  children,
});

const contest: ContestContent = {
  reference: "contest",
  title: { en: "Contest" },
  resultType: { name: "does not matter" },
  markingType: {
    minMarks: 1,
    maxMarks: 3,
    blankSubmission: "active_choice",
    encoding: { codeSize: 1, maxSize: 1, cryptogramCount: 1 },
  },
  options: [
    option("party-1", [option("candidate-1a"), option("candidate-1b")]),
    option("party-2", [option("candidate-2a")]),
    option("party-without-candidates"),
  ],
};

const rows: { name: string; selections: string[]; crossParty: boolean }[] = [
  { name: "empty input", selections: [], crossParty: false },
  { name: "one party", selections: ["party-1"], crossParty: false },
  {
    name: "a party and its candidates",
    selections: ["party-1", "candidate-1a", "candidate-1b"],
    crossParty: false,
  },
  {
    name: "candidates of one party",
    selections: ["candidate-1a", "candidate-1b"],
    crossParty: false,
  },
  {
    name: "a party without candidates",
    selections: ["party-without-candidates"],
    crossParty: false,
  },
  { name: "two parties", selections: ["party-1", "party-2"], crossParty: true },
  {
    name: "a party and a candidate of another party",
    selections: ["party-1", "candidate-2a"],
    crossParty: true,
  },
  {
    name: "a candidate and a later party",
    selections: ["candidate-1a", "party-2"],
    crossParty: true,
  },
  {
    name: "candidates of two parties",
    selections: ["candidate-1a", "candidate-2a"],
    crossParty: true,
  },
  {
    name: "a party without candidates and a candidate",
    selections: ["party-without-candidates", "candidate-1a"],
    crossParty: true,
  },
];

describe("BelgiumBallotValidator", () => {
  const validator = new BelgiumBallotValidator(contest);

  rows.forEach(({ name, selections, crossParty }) => {
    it(`${name}: ${crossParty ? "cross_party_voting" : "no errors"}`, () => {
      const pile = {
        multiplier: 1,
        optionSelections: selections.map((reference) => ({ reference })),
      };
      const errors = validator.validate(pile).map((e) => e.message);
      expect(errors).to.deep.equal(crossParty ? ["cross_party_voting"] : []);
    });
  });
});
