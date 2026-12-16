import {
  validateBallotSelection,
  validateContestSelection,
} from "../lib/av_client/validate_selections";
import { expect } from "chai";
import {
  ContestConfig,
  BallotSelection,
  BallotConfig,
  ContestConfigMap,
  VotingRoundConfig,
} from "../lib/av_client/types";
import { CorruptSelectionError } from "../lib/av_client/errors";

const contestOne: ContestConfig = {
  address: "",
  author: "",
  parentAddress: "",
  previousAddress: "",
  registeredAt: "",
  signature: "",
  type: "ContestConfigItem",
  content: {
    reference: "contest-1",
    markingType: {
      minMarks: 1,
      maxMarks: 1,
      blankSubmission: "disabled",
      encoding: {
        codeSize: 1,
        maxSize: 1,
        cryptogramCount: 1,
      },
    },
    resultType: {
      name: "does not matter right now",
    },
    title: { en: "Contest 1" },
    subtitle: { en: "Contest 1" },
    description: { en: "Contest 1" },
    options: [
      {
        reference: "option-1",
        code: 1,
        title: { en: "Option 1" },
        subtitle: { en: "Option 1" },
        description: { en: "Option 1" },
      },
      {
        reference: "option-3",
        code: 3,
        title: { en: "Option 3" },
        subtitle: { en: "Option 3" },
        description: { en: "Option 3" },
      },
    ],
  },
};

const contestTwo: ContestConfig = {
  address: "",
  author: "",
  parentAddress: "",
  previousAddress: "",
  registeredAt: "",
  signature: "",
  type: "ContestConfigItem",
  content: {
    reference: "contest-2",
    markingType: {
      minMarks: 1,
      maxMarks: 2,
      blankSubmission: "active_choice",
      encoding: {
        codeSize: 1,
        maxSize: 2,
        cryptogramCount: 1,
      },
    },
    resultType: {
      name: "does not matter right now",
    },
    title: { en: "Contest 2" },
    subtitle: { en: "Contest 2" },
    description: { en: "Contest 2" },
    options: [
      {
        reference: "option-a",
        code: 1,
        title: { en: "Option a" },
        subtitle: { en: "Option a" },
        description: { en: "Option a" },
      },
    ],
  },
};

describe("validateContestSelection", () => {
  context("when given a valid contest selection", () => {
    const contestSelection = {
      reference: "contest-1",
      piles: [{
        multiplier: 1,
        optionSelections: [{ reference: "option-1" }],
      }]

    };

    it("does not throw error", () => {
      expect(() => {
        validateContestSelection(contestOne, contestSelection, 1);
      }).to.not.throw();
    });
  });

  context("when given a contest selection with wrong reference", () => {
    const contestSelection = {
      reference: "wrong-contest-reference",
      piles: [{
        multiplier: 1,
        optionSelections: [{ reference: "option-1" }],
      }]
    };

    it("throws an error", () => {
      expect(() => {
        validateContestSelection(contestOne, contestSelection, 1);
      }).to.throw(
        CorruptSelectionError,
        "Contest selection is not matching contest config"
      );
    });
  });

  context(
    "when given a contest selection with no selections and blank disabled",
    () => {
      const contestSelection = {
        reference: "contest-1",
        piles: [{
          multiplier: 1,
          optionSelections: [],
        }]
      };

      it("throws an error", () => {
        expect(() => {
          validateContestSelection(contestOne, contestSelection, 1);
        }).to.throw(
          CorruptSelectionError,
          "Blank submissions are not allowed in this contest"
        );
      });
    }
  );

  context(
    "when given a contest selection with no selections and blank enabled",
    () => {
      const contestSelection = {
        reference: "contest-2",
        piles: [{
          multiplier: 1,
          optionSelections: [],
        }]
      };

      it("does not throw an error", () => {
        expect(() => {
          validateContestSelection(contestTwo, contestSelection, 1);
        }).to.not.throw();
      });
    }
  );

  context("when given a contest selection with two selections", () => {
    const contestSelection = {
      reference: "contest-1",
      piles: [{
        multiplier: 1,
        optionSelections: [{ reference: "option-1" }, { reference: "option-3" }],
      }]
    };

    it("throws an error", () => {
      expect(() => {
        validateContestSelection(contestOne, contestSelection, 1);
      }).to.throw(
        CorruptSelectionError,
        "Contest selection does not contain a valid amount of option selections"
      );
    });
  });

  context("when given a contest selection with wrong options", () => {
    const contestSelection = {
      reference: "contest-1",
      piles: [{
        multiplier: 1,
        optionSelections: [{ reference: "option-2" }],
      }]
    };

    it("throws an error", () => {
      expect(() => {
        validateContestSelection(contestOne, contestSelection, 1);
      }).to.throw(CorruptSelectionError, "Option config not found");
    });
  });

  context("with weight split into piles", () => {
    const contestWithMaxPiles: ContestConfig = {
      ...contestTwo,
      content: { ...contestTwo.content, markingType: { ...contestTwo.content.markingType, maxPiles: 2 } },
    };
    const piles = (count: number) => Array.from({ length: count }, () => ({
      multiplier: 1,
      optionSelections: [{ reference: "option-a" }],
    }));

    it("accepts piles up to maxPiles", () => {
      expect(() => {
        validateContestSelection(contestWithMaxPiles, { reference: "contest-2", piles: piles(2) }, 2);
      }).to.not.throw();
    });

    it("throws when there are more piles than maxPiles", () => {
      expect(() => {
        validateContestSelection(contestWithMaxPiles, { reference: "contest-2", piles: piles(3) }, 3);
      }).to.throw(CorruptSelectionError, "Weight is distributed more than allowed.");
    });

    it("throws when the multipliers add up to more than the voter's weight", () => {
      expect(() => {
        validateContestSelection(contestWithMaxPiles, { reference: "contest-2", piles: piles(2) }, 1);
      }).to.throw(CorruptSelectionError, "Selection sum is larger than voting weight.");
    });
  });
});

describe("validateBallotSelection", () => {
  const ballotConfig: BallotConfig = {
    address: "",
    author: "",
    parentAddress: "",
    previousAddress: "",
    registeredAt: "",
    signature: "",
    type: "BallotConfigItem",
    content: {
      reference: "ballot-1",
      voterGroup: "4",
      contestReferences: ["contest-1", "contest-2"],
    },
  };

  const votingRoundConfig: VotingRoundConfig = {
    address: "",
    author: "",
    parentAddress: "",
    previousAddress: "",
    content: {
      status: "open",
      reference: "voting-round-1",
      contestReferences: ["contest-1", "contest-2"],
    },
    registeredAt: "",
    signature: "",
    type: "VotingRoundConfigItem",
  };

  const contestConfigs: ContestConfigMap = {
    [contestOne.content.reference]: contestOne,
    [contestTwo.content.reference]: contestTwo,
  };

  context("when given a valid ballot selection", () => {
    const ballotSelection: BallotSelection = {
      reference: "ballot-1",
      contestSelections: [
        {
          reference: "contest-1",
          piles: [{
            multiplier: 1,
            optionSelections: [{ reference: "option-1" }],
          }]
        },
        {
          reference: "contest-2",
          piles: [{
            multiplier: 1,
            optionSelections: [{ reference: "option-a" }],
          }]
        },
      ],
    };

    it("does not throw errors", () => {
      expect(() => {
        validateBallotSelection(
          ballotConfig,
          contestConfigs,
          ballotSelection,
          votingRoundConfig,
          1
        );
      }).to.not.throw();
    });
  });

  context("when given a ballot selection with wrong reference", () => {
    const ballotSelection: BallotSelection = {
      reference: "wrong-reference",
      contestSelections: [
        {
          reference: "contest-1",
          piles: [{
            multiplier: 1,
            optionSelections: [{ reference: "option-1" }],
          }]
        },
        {
          reference: "contest-2",
          piles: [{
            multiplier: 1,
            optionSelections: [{ reference: "option-a" }],
          }]
        },
      ],
    };

    it("throws errors", () => {
      expect(() => {
        validateBallotSelection(
          ballotConfig,
          contestConfigs,
          ballotSelection,
          votingRoundConfig,
          1
        );
      }).to.throw(
        CorruptSelectionError,
        "Ballot selection does not match ballot config"
      );
    });
  });

  context("when a selected contest has no contest config", () => {
    const ballotSelection: BallotSelection = {
      reference: "ballot-1",
      contestSelections: [
        { reference: "contest-1", piles: [{ multiplier: 1, optionSelections: [{ reference: "option-1" }] }] },
        { reference: "contest-2", piles: [{ multiplier: 1, optionSelections: [{ reference: "option-a" }] }] },
      ],
    };

    it("throws errors", () => {
      expect(() => {
        validateBallotSelection(
          ballotConfig,
          { [contestOne.content.reference]: contestOne },
          ballotSelection,
          votingRoundConfig,
          1
        );
      }).to.throw(CorruptSelectionError, "Contest config not found");
    });
  });

  context(
    "when given ballot selection with missing contests according to voting round",
    () => {
      const votingRoundConfig: VotingRoundConfig = {
        address: "",
        author: "",
        parentAddress: "",
        previousAddress: "",
        content: {
          status: "open",
          reference: "voting-round-1",
          contestReferences: ["contest-1", "contest-2"],
        },
        registeredAt: "",
        signature: "",
        type: "VotingRoundConfigItem",
      };

      const ballotSelection: BallotSelection = {
        reference: "ballot-1",
        contestSelections: [
          {
            reference: "contest-1",
            piles: [{
              multiplier: 1,
              optionSelections: [{ reference: "option-1" }],
            }]
          },
        ],
      };

      it("throws errors", () => {
        expect(() => {
          validateBallotSelection(
            ballotConfig,
            contestConfigs,
            ballotSelection,
            votingRoundConfig,
            1
          );
        }).to.throw(
          CorruptSelectionError,
          "Contest selections do not match the contests allowed by the ballot or voting round"
        );
      });

      context(
        "when given ballot selection with missing contests according to ballot config",
        () => {
          const votingRoundConfig: VotingRoundConfig = {
            address: "",
            author: "",
            parentAddress: "",
            previousAddress: "",
            content: {
              status: "open",
              reference: "voting-round-1",
              contestReferences: ["contest-1"],
            },
            registeredAt: "",
            signature: "",
            type: "VotingRoundConfigItem",
          };

          const ballotSelection: BallotSelection = {
            reference: "ballot-1",
            contestSelections: [
              {
                reference: "contest-1",
                piles: [{
                  multiplier: 1,
                  optionSelections: [{ reference: "option-1" }],
                }]
              },
            ],
          };

          it("accepts the selection", () => {
            expect(() => {
              validateBallotSelection(
                ballotConfig,
                contestConfigs,
                ballotSelection,
                votingRoundConfig,
                1
              );
            }).to.not.throw();
          });

          context(
            "when given a ballot selection with duplicate contest votes",
            () => {
              const ballotSelection: BallotSelection = {
                reference: "ballot-1",
                contestSelections: [
                  {
                    reference: "contest-1",
                    piles: [{
                      multiplier: 1,
                      optionSelections: [{ reference: "option-1" }],
                    }]
                  },
                  {
                    reference: "contest-1",
                    piles: [{
                      multiplier: 1,
                      optionSelections: [{ reference: "option-1" }],
                    }]
                  },
                ],
              };

              it("throws errors", () => {
                expect(() => {
                  validateBallotSelection(
                    ballotConfig,
                    contestConfigs,
                    ballotSelection,
                    votingRoundConfig,
                    1
                  );
                }).to.throw(
                  CorruptSelectionError,
                  "Contest selections do not match the contests allowed by the ballot or voting round"
                );
              });
            }
          );

          context(
            "when given a contest outside the voting round but inside ballot",
            () => {
              const ballotSelection: BallotSelection = {
                reference: "ballot-1",
                contestSelections: [
                  {
                    reference: "contest-1",
                    piles: [{
                      multiplier: 1,
                      optionSelections: [{ reference: "option-1" }],
                    }]
                  },
                  {
                    reference: "contest-2",
                    piles: [{
                      multiplier: 1,
                      optionSelections: [{ reference: "option-1" }],
                    }]
                  },
                ],
              };

              const votingRoundConfig: VotingRoundConfig = {
                address: "",
                author: "",
                parentAddress: "",
                previousAddress: "",
                content: {
                  status: "open",
                  reference: "voting-round-1",
                  contestReferences: ["contest-1"],
                },
                registeredAt: "",
                signature: "",
                type: "VotingRoundConfigItem",
              };

              it("throws errors", () => {
                expect(() => {
                  validateBallotSelection(
                    ballotConfig,
                    contestConfigs,
                    ballotSelection,
                    votingRoundConfig,
                    1
                  );
                }).to.throw(
                  CorruptSelectionError,
                  "Contest selections do not match the contests allowed by the ballot or voting round"
                );
              });
            }
          );
        }
      );
    }
  );
});
