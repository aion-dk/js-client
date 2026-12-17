import { expect } from "chai";
import SelectionPileValidator from "../../lib/validators/selectionPileValidator";
import { validateContestSelection } from "../../lib/av_client/validate_selections";
import { CorruptSelectionError } from "../../lib/av_client/errors";
import {
  ContestConfig,
  ContestContent,
  MarkingType,
  OptionContent,
  OptionSelection,
} from "../../lib/av_client/types";

// Every ballot-validation bug so far was an edge case of one voting type.
// A new bug adds a row to the matching table, not a new test file.
//
// Each row runs one selection pile through both validators:
// - SelectionPileValidator (voter's device): `errors`, `lazyErrors` and `incomplete`.
// - validateContestSelection (before encryption): `corrupt` is the expected error message.
type Row = {
  name: string;
  selections: OptionSelection[];
  explicitBlank?: boolean;
  errors?: string[];
  lazyErrors?: string[];
  incomplete?: boolean;
  corrupt?: string;
  pending?: string;
};

type Table = {
  votingType: string;
  contest: ContestContent;
  rows: Row[];
};

const option = (reference: string, extra: Partial<OptionContent> = {}): OptionContent => ({
  reference,
  code: 1,
  title: { en: reference },
  ...extra,
});

const contest = (markingType: Partial<MarkingType>, options: OptionContent[]): ContestContent => ({
  reference: "contest",
  title: { en: "Contest" },
  resultType: { name: "does not matter" },
  options,
  markingType: {
    minMarks: 1,
    maxMarks: 2,
    blankSubmission: "active_choice",
    encoding: { codeSize: 1, maxSize: 1, cryptogramCount: 1 },
    ...markingType,
  },
});

const select = (...references: string[]): OptionSelection[] =>
  references.map((reference) => ({ reference }));
const times = (reference: string, count: number): string[] => Array(count).fill(reference);
const writeIn = (text?: string): OptionSelection[] => [{ reference: "write-in", text }];

const tables: Table[] = [
  {
    votingType: "plain",
    contest: contest({ minMarks: 1, maxMarks: 2, votesAllowedPerOption: 1 }, [
      option("a"),
      option("b"),
      option("c"),
    ]),
    rows: [
      { name: "empty input is a valid but incomplete pile", selections: [], incomplete: true },
      { name: "explicit blank", selections: [], explicitBlank: true },
      {
        name: "explicit blank with a selection",
        selections: select("a"),
        explicitBlank: true,
        errors: ["blank"],
      },
      { name: "min votes boundary", selections: select("a") },
      { name: "max votes boundary", selections: select("a", "b") },
      {
        name: "above max votes",
        selections: select("a", "b", "c"),
        errors: ["too_many"],
        corrupt: "Contest selection does not contain a valid amount of option selections",
      },
      {
        name: "same option twice",
        selections: select("a", "a"),
        errors: ["too_many_duplicates"],
        corrupt: "Option selected more times than allowed",
      },
      {
        name: "unknown reference",
        selections: select("x"),
        errors: ["invalid_reference"],
        corrupt: "Option config not found",
      },
      {
        name: "reference with leading whitespace",
        selections: select(" a"),
        errors: ["invalid_reference"],
        corrupt: "Option config not found",
      },
      {
        name: "reference with trailing whitespace",
        selections: select("a "),
        errors: ["invalid_reference"],
        corrupt: "Option config not found",
      },
      {
        name: "text on an option without write-in is ignored",
        selections: [{ reference: "a", text: "<script>" }],
      },
    ],
  },
  {
    votingType: "plain, blank disabled",
    contest: contest({ blankSubmission: "disabled" }, [option("a"), option("b")]),
    rows: [
      {
        name: "empty input",
        selections: [],
        incomplete: true,
        corrupt: "Blank submissions are not allowed in this contest",
      },
      { name: "min votes boundary", selections: select("a") },
    ],
  },
  {
    votingType: "plain, implicit blank",
    contest: contest({ blankSubmission: "implicit", minMarks: 2 }, [option("a"), option("b")]),
    rows: [
      { name: "empty input is a complete blank vote", selections: [] },
      {
        name: "below min votes",
        selections: select("a"),
        incomplete: true,
        corrupt: "Contest selection does not contain a valid amount of option selections",
      },
      { name: "min votes boundary", selections: select("a", "b") },
    ],
  },
  {
    votingType: "min votes above one, with an exclusive option",
    contest: contest({ minMarks: 2, maxMarks: 3 }, [
      option("a"),
      option("b"),
      option("none", { exclusive: true }),
    ]),
    rows: [
      {
        name: "below min votes",
        selections: select("a"),
        incomplete: true,
        corrupt: "Contest selection does not contain a valid amount of option selections",
      },
      { name: "min votes boundary", selections: select("a", "b") },
      { name: "exclusive option alone satisfies min votes", selections: select("none") },
      {
        name: "exclusive option with another option",
        selections: select("none", "a"),
        errors: ["exclusive"],
        corrupt: "Exclusive option selected with other options",
        pending: "validateContestSelection doesn't check exclusive options",
      },
    ],
  },
  {
    votingType: "children options",
    contest: contest({ minMarks: 1, maxMarks: 4 }, [
      option("list", {
        minChooseableSuboptions: 2,
        maxChooseableSuboptions: 2,
        children: [option("child-1"), option("child-2"), option("child-3")],
      }),
      option("other"),
    ]),
    rows: [
      {
        name: "list alone is below list min children as a lazy error",
        selections: select("list"),
        lazyErrors: ["below_list_limit"],
      },
      { name: "list max children boundary", selections: select("child-1", "child-2") },
      { name: "list and its children", selections: select("list", "child-1", "child-2") },
      {
        name: "below list min children only shows as a lazy error",
        selections: select("child-1"),
        lazyErrors: ["below_list_limit"],
      },
      {
        name: "above list max children",
        selections: select("child-1", "child-2", "child-3"),
        errors: ["exceeded_list_limit"],
        corrupt: "List limit exceeded",
        pending: "validateContestSelection doesn't check list limits",
      },
      { name: "blank pile skips lazy list errors", selections: [], explicitBlank: true },
      {
        name: "unknown child reference",
        selections: select("child-9"),
        errors: ["invalid_reference"],
        lazyErrors: ["invalid_reference", "below_list_limit"],
        corrupt: "Option config not found",
      },
    ],
  },
  {
    votingType: "split votes (max 2 piles)",
    contest: contest({ maxPiles: 2 }, [option("a"), option("b")]),
    rows: [{ name: "fewer piles than the maximum", selections: select("a") }],
  },
  {
    votingType: "multiple votes per option",
    contest: contest({ minMarks: 1, maxMarks: 4, votesAllowedPerOption: 2 }, [
      option("a"),
      option("b"),
    ]),
    rows: [
      { name: "per-option limit boundary", selections: select("a", "a") },
      { name: "max votes boundary", selections: select(...times("a", 2), ...times("b", 2)) },
      {
        name: "above per-option limit",
        selections: select(...times("a", 3)),
        errors: ["too_many_duplicates"],
        corrupt: "Option selected more times than allowed",
      },
      {
        name: "above max votes and per-option limit",
        selections: select(...times("a", 3), ...times("b", 2)),
        errors: ["too_many", "too_many_duplicates"],
        corrupt: "Contest selection does not contain a valid amount of option selections",
      },
    ],
  },
  {
    votingType: "quadratic",
    contest: contest(
      { minMarks: 1, maxMarks: 9, quadraticVoting: true, quadraticVotingVoiceCredits: 9 },
      [option("a"), option("b")],
    ),
    rows: [
      { name: "one vote each", selections: select("a", "b") },
      { name: "credits boundary on one option (3² = 9)", selections: select(...times("a", 3)) },
      {
        name: "credits spread over options (2² + 2² = 8)",
        selections: select(...times("a", 2), ...times("b", 2)),
      },
      {
        name: "above credits (3² + 1² = 10)",
        selections: select(...times("a", 3), "b"),
        errors: ["too_many_credits"],
        corrupt: "Contest selection exceeds the quadratic voting credits limit",
      },
      {
        name: "above credits and max votes",
        selections: select(...times("a", 10)),
        errors: ["too_many", "too_many_credits"],
        corrupt: "Contest selection does not contain a valid amount of option selections",
      },
    ],
  },
  {
    votingType: "quadratic without credits",
    contest: contest({ quadraticVoting: true }, [option("a")]),
    rows: [
      {
        name: "any vote is above zero credits",
        selections: select("a"),
        errors: ["too_many_credits"],
        corrupt: "Contest selection exceeds the quadratic voting credits limit",
      },
    ],
  },
  {
    votingType: "quadratic with a per-option limit",
    contest: contest(
      {
        minMarks: 1,
        maxMarks: 9,
        quadraticVoting: true,
        quadraticVotingVoiceCredits: 9,
        votesAllowedPerOption: 2,
      },
      [option("a"), option("b")],
    ),
    rows: [
      { name: "per-option limit boundary", selections: select("a", "a", "b") },
      {
        name: "within credits but above per-option limit",
        selections: select(...times("a", 3)),
        errors: ["too_many_duplicates"],
        corrupt: "Option selected more times than allowed",
      },
    ],
  },
  {
    // maxSize counts bytes of the UTF-8 string, not characters.
    votingType: "write-ins (max 28 bytes)",
    contest: contest({ minMarks: 1, maxMarks: 2 }, [
      option("a"),
      option("write-in", { writeIn: { maxSize: 28, encoding: "utf8" } }),
    ]),
    rows: [
      {
        name: "missing text",
        selections: writeIn(undefined),
        errors: ["write_in_required"],
        corrupt: "Expected write in text missing for option selection",
      },
      {
        name: "empty text",
        selections: writeIn(""),
        errors: ["write_in_required"],
        corrupt: "Expected write in text missing for option selection",
      },
      {
        name: "whitespace only",
        selections: writeIn("   "),
        errors: ["write_in_empty"],
        corrupt: "Write-in cannot be empty",
      },
      {
        name: "newline only",
        selections: writeIn("\n"),
        errors: ["write_in_empty"],
        corrupt: "Write-in cannot be empty",
      },
      {
        name: "non-breaking space only",
        selections: writeIn(" "),
        errors: ["write_in_empty"],
        corrupt: "Write-in cannot be empty",
      },
      { name: "leading and trailing whitespace", selections: writeIn("  Bob  ") },
      { name: "ASCII apostrophe", selections: writeIn("O'Brien") },
      { name: "left single quote (‘)", selections: writeIn("O‘Brien") },
      { name: "mobile apostrophe (’)", selections: writeIn("O’Brien") },
      { name: "hyphen", selections: writeIn("Jean-Luc") },
      { name: "allowed symbols", selections: writeIn("(a),.?!@€£¥") },
      { name: "newline inside the text", selections: writeIn("line\nnext") },
      { name: "non-ASCII letters", selections: writeIn("Åse Ødegård") },
      { name: "non-Latin script", selections: writeIn("日本語") },
      { name: "max length boundary, ASCII (28 bytes)", selections: writeIn("a".repeat(28)) },
      {
        name: "above max length, ASCII (29 bytes)",
        selections: writeIn("a".repeat(29)),
        errors: ["write_in_too_long"],
        corrupt: "Max size exceeded for write in text",
      },
      {
        name: "max length boundary, 2-byte letters (14 × Å = 28 bytes)",
        selections: writeIn("Å".repeat(14)),
      },
      {
        name: "above max length, 2-byte letters (15 × Å = 30 bytes)",
        selections: writeIn("Å".repeat(15)),
        errors: ["write_in_too_long"],
        corrupt: "Max size exceeded for write in text",
      },
      {
        name: "Windows newline",
        selections: writeIn("a\r\nb"),
        errors: ["write_in_not_supported"],
        corrupt: "Invalid characters on write-in",
      },
      {
        name: "tab",
        selections: writeIn("a\tb"),
        errors: ["write_in_not_supported"],
        corrupt: "Invalid characters on write-in",
      },
      {
        name: "emoji",
        selections: writeIn("hi 😀"),
        errors: ["write_in_not_supported"],
        corrupt: "Invalid characters on write-in",
      },
      {
        name: "markup",
        selections: writeIn("<b>x</b>"),
        errors: ["write_in_not_supported"],
        corrupt: "Invalid characters on write-in",
      },
      {
        name: "too long and unsupported characters",
        selections: writeIn("<".repeat(29)),
        errors: ["write_in_too_long", "write_in_not_supported"],
        corrupt: "Max size exceeded for write in text",
      },
      {
        name: "write-in with a regular option",
        selections: [{ reference: "a" }, { reference: "write-in", text: "Bob" }],
      },
    ],
  },
  {
    votingType: "write-in without max size",
    contest: contest({}, [
      option("write-in", { writeIn: { encoding: "utf8" } as OptionContent["writeIn"] }),
    ]),
    rows: [
      {
        name: "any text is too long",
        selections: writeIn("a"),
        errors: ["write_in_too_long"],
        corrupt: "Max size exceeded for write in text",
      },
    ],
  },
];

const contestConfig = (content: ContestContent): ContestConfig => ({
  address: "",
  author: "",
  parentAddress: "",
  previousAddress: "",
  registeredAt: "",
  signature: "",
  type: "ContestConfigItem",
  content,
});

tables.forEach(({ votingType, contest, rows }) => {
  describe(`Ballot validation edge cases: ${votingType}`, () => {
    const validator = new SelectionPileValidator(contest);

    rows.forEach((row) => {
      const test = row.pending ? it.skip : it;
      const pile = {
        multiplier: 1,
        optionSelections: row.selections,
        explicitBlank: row.explicitBlank,
      };
      const errors = row.errors ?? [];
      const lazyErrors = row.lazyErrors ?? errors;

      test(`${row.name}${row.pending ? ` (pending: ${row.pending})` : ""}`, () => {
        expect(validator.validate(pile).map((e) => e.message)).to.deep.equal(errors);
        expect(validator.validate(pile, true).map((e) => e.message)).to.deep.equal(lazyErrors);
        expect(validator.isComplete(pile)).to.equal(errors.length === 0 && !row.incomplete);

        const contestSelection = { reference: contest.reference, piles: [pile] };
        const validate = () =>
          validateContestSelection(contestConfig(contest), contestSelection, 1);
        if (row.corrupt) {
          expect(validate).to.throw(CorruptSelectionError, row.corrupt);
        } else {
          expect(validate).to.not.throw();
        }
      });
    });
  });
});
