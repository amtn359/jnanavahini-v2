// Jnanavahini Student Hub — Bilingual Content & Official Exam Directory
// Imported verbatim from Jnanavahini-Bilingual-Sample-Packs.json (schemaVersion 1)
// Publication status: test_only_pending_educator_review (Development sample · Original chapter practice)

export type HubLocale = 'en' | 'kn';

export interface BilingualText {
  en: string;
  kn: string;
}

export interface ChoiceOption {
  id: string;
  label: BilingualText;
}

export interface RubricCriterion {
  marks: number;
  criterion: BilingualText;
}

export interface SingleChoiceAssessment {
  type: 'single_choice';
  correctChoiceId: string;
  choices: ChoiceOption[];
}

export interface NumberAssessment {
  type: 'number';
  value: number;
  absoluteTolerance: number;
  displayCurrency?: 'INR';
  unit?: string;
}

export interface SelfMarkAssessment {
  type: 'self_mark';
  rubric: RubricCriterion[];
}

export type ItemAssessment = SingleChoiceAssessment | NumberAssessment | SelfMarkAssessment;

export interface PracticeItem {
  id: string;
  version: number;
  stage: 'practice' | 'mock';
  objective: string;
  marks: number;
  prompt: BilingualText;
  hints: BilingualText[];
  solution: BilingualText;
  commonError: BilingualText;
  assessment: ItemAssessment;
  retryItemId?: string;
}

export interface StudyPack {
  id: string;
  grade: 'class_10' | 'ii_puc';
  stream?: string;
  subject: BilingualText;
  topic: BilingualText;
  objectives: Array<{ id: string; label: BilingualText }>;
  practice: {
    suggestedMinutes: number;
    itemIds: string[];
    reveal: string;
    hintsAvailable: boolean;
  };
  mock: {
    suggestedMinutes: number;
    itemIds: string[];
    timer: string;
    answerKeyReveal: string;
    hintsAvailableBeforeSubmit: boolean;
    markPerObjectiveItem: string;
    maxMarks: number;
  };
  items: PracticeItem[];
}

export interface SamplePackBundle {
  schemaVersion: number;
  purpose: string;
  publicationStatus: string;
  provenance: string;
  locales: HubLocale[];
  studentInstructions: {
    practice: BilingualText;
    mock: BilingualText;
    label: BilingualText;
  };
  qaVectors: Array<{ id: string; flow: string; steps: string; expected: string }>;
  packs: StudyPack[];
}

export const STUDENT_HUB_BUNDLE: SamplePackBundle = {
  "schemaVersion": 1,
  "purpose": "development_fixture",
  "publicationStatus": "test_only_pending_educator_review",
  "provenance": "Original sample content. The short mocks are chapter practice and do not claim KSEAB blueprint or marking-scheme alignment.",
  "locales": [
    "en",
    "kn"
  ],
  "studentInstructions": {
    "practice": {
      "en": "Attempt each question before checking. Use the hints in order when you are stuck. Use a notebook for questions that ask you to show your work.",
      "kn": "ಉತ್ತರ ಪರಿಶೀಲಿಸುವ ಮೊದಲು ಪ್ರತಿ ಪ್ರಶ್ನೆಯನ್ನು ಪ್ರಯತ್ನಿಸಿ. ಸಿಲುಕಿದರೆ ಸುಳಿವುಗಳನ್ನು ಕ್ರಮವಾಗಿ ಬಳಸಿ. ಲೆಕ್ಕದ ಹಂತಗಳನ್ನು ತೋರಿಸಬೇಕಾದ ಪ್ರಶ್ನೆಗಳಿಗೆ ನೋಟ್‌ಬುಕ್ ಬಳಸಿ."
    },
    "mock": {
      "en": "Allow about 15 minutes. Timing is optional. Answer all four questions. Show your work on paper where asked. Check the answer key only after submitting or finishing. Total 10 marks.",
      "kn": "ಸುಮಾರು 15 ನಿಮಿಷ ಮೀಸಲಿಡಿ. ಸಮಯ ಮಿತಿ ಐಚ್ಛಿಕ. ನಾಲ್ಕೂ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ. ಕೇಳಿದ ಕಡೆ ಲೆಕ್ಕದ ಹಂತಗಳನ್ನು ಕಾಗದದಲ್ಲಿ ತೋರಿಸಿ. ಸಲ್ಲಿಸಿದ ಅಥವಾ ಮುಗಿಸಿದ ನಂತರವೇ ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ. ಒಟ್ಟು 10 ಅಂಕಗಳು."
    },
    "label": {
      "en": "Development sample · Original chapter practice",
      "kn": "ಅಭಿವೃದ್ಧಿ ಪರೀಕ್ಷಾ ಮಾದರಿ · ಅಧ್ಯಾಯದ ಸ್ವರಚಿತ ಅಭ್ಯಾಸ"
    }
  },
  "qaVectors": [
    {
      "id": "QA-01",
      "flow": "language_switch",
      "steps": "Open M10-AP-P01, choose B, open hint 1, and switch EN → KN before checking.",
      "expected": "Same item, choice B, and hint level remain selected. Kannada prompt and feedback render."
    },
    {
      "id": "QA-02",
      "flow": "numeric_normalization",
      "steps": "Enter -5 and −5 separately for M10-AP-P02. Enter +5. For PUC2-ACC-P02 try 6000, 6,000, ₹6,000, and ೬೦೦೦.",
      "expected": "Accept both minus forms and all four currency forms. Reject +5. Blank, NaN, partial matches, and unexpected trailing text show an input error without counting as an attempt."
    },
    {
      "id": "QA-03",
      "flow": "retry_and_schedule",
      "steps": "Miss M10-AP-P01, reveal the explanation, then use Try a similar question. Seed local date 2026-12-11. Exercise missed, correct with hint, and correct independently on separate attempts.",
      "expected": "The similar item is M10-AP-P02. Next-review dates are 2026-12-12, 2026-12-14, and 2026-12-18 respectively."
    },
    {
      "id": "QA-04",
      "flow": "mock_answer_visibility",
      "steps": "Open either mock. Reach question four, mark for review, and switch language. Submit and review.",
      "expected": "Four questions and 10 possible marks. Hints, answers, and rubric controls are hidden before submission. Preserve answers and review flags across languages. Show explanations and rubrics after submission."
    },
    {
      "id": "QA-05",
      "flow": "math_scoring",
      "steps": "Submit mock answers C and 73 for the first two Maths items. In item 3 check the first two rubric criteria. In item 4 check all four.",
      "expected": "Auto score 3/3, rubric self-check 6/7, and combined practice score 9/10 labelled self-assessed. Before self-marking show 3/3 auto and 7 marks awaiting self-check."
    },
    {
      "id": "QA-06",
      "flow": "commerce_scoring",
      "steps": "Submit mock answers C and 7,200 for the first two Commerce items. Mark all three criteria for item 3 and all four for item 4.",
      "expected": "Auto score 1/3, rubric self-check 7/7, and combined practice score 8/10 labelled self-assessed. Feedback identifies the nine-month factor for item 2."
    },
    {
      "id": "QA-07",
      "flow": "guest_save_and_timer",
      "steps": "Run the mock in guest and device-local modes. Exercise untimed, running, and paused states. Reload during an opted-in paused mock. Clear progress.",
      "expected": "Untimed mode remains usable. Opted-in restore includes remaining time, paused state, and responses. Guest mode persists no learner responses. Clearing removes only Student Hub state."
    }
  ],
  "packs": [
    {
      "id": "JH-SAMPLE-M10-AP",
      "grade": "class_10",
      "subject": {
        "en": "Mathematics",
        "kn": "ಗಣಿತ"
      },
      "topic": {
        "en": "Arithmetic progressions",
        "kn": "ಸಮಾಂತರ ಶ್ರೇಢಿಗಳು"
      },
      "objectives": [
        {
          "id": "common-difference",
          "label": {
            "en": "Find a signed common difference",
            "kn": "ಚಿಹ್ನೆಯೊಡನೆ ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸವನ್ನು ಕಂಡುಹಿಡಿಯುವುದು"
          }
        },
        {
          "id": "nth-term",
          "label": {
            "en": "Calculate a term from its position",
            "kn": "ಸ್ಥಾನದಿಂದ ಪದದ ಮೌಲ್ಯ ಲೆಕ್ಕ ಹಾಕುವುದು"
          }
        },
        {
          "id": "term-position",
          "label": {
            "en": "Find the position of a given term",
            "kn": "ಕೊಟ್ಟ ಪದದ ಸ್ಥಾನವನ್ನು ಕಂಡುಹಿಡಿಯುವುದು"
          }
        },
        {
          "id": "finite-sum",
          "label": {
            "en": "Calculate the sum of the first n terms",
            "kn": "ಮೊದಲ n ಪದಗಳ ಮೊತ್ತ ಲೆಕ್ಕ ಹಾಕುವುದು"
          }
        }
      ],
      "practice": {
        "suggestedMinutes": 15,
        "itemIds": [
          "M10-AP-P01",
          "M10-AP-P02",
          "M10-AP-P03",
          "M10-AP-P04",
          "M10-AP-P05"
        ],
        "reveal": "after_attempt_or_stuck",
        "hintsAvailable": true
      },
      "mock": {
        "suggestedMinutes": 15,
        "itemIds": [
          "M10-AP-M01",
          "M10-AP-M02",
          "M10-AP-M03",
          "M10-AP-M04"
        ],
        "timer": "optional",
        "answerKeyReveal": "after_submit",
        "hintsAvailableBeforeSubmit": false,
        "markPerObjectiveItem": "all_or_nothing",
        "maxMarks": 10
      },
      "items": [
        {
          "id": "M10-AP-P01",
          "version": 1,
          "stage": "practice",
          "objective": "common-difference",
          "marks": 1,
          "prompt": {
            "en": "What is the common difference of 18, 14, 10, 6, …?",
            "kn": "18, 14, 10, 6, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯ ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸ ಎಷ್ಟು?"
          },
          "hints": [
            {
              "en": "Compare two adjacent terms.",
              "kn": "ಅಕ್ಕಪಕ್ಕದ ಎರಡು ಪದಗಳನ್ನು ಹೋಲಿಸಿ."
            },
            {
              "en": "Subtract the first term from the second: 14 − 18.",
              "kn": "ಎರಡನೆಯ ಪದದಿಂದ ಮೊದಲ ಪದವನ್ನು ಕಳೆಯಿರಿ: 14 − 18."
            }
          ],
          "solution": {
            "en": "14 − 18 = −4, and 10 − 14 = −4. The common difference is −4.",
            "kn": "14 − 18 = −4 ಮತ್ತು 10 − 14 = −4. ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸ −4."
          },
          "commonError": {
            "en": "Subtracting in reverse order and getting +4.",
            "kn": "ವ್ಯವಕಲನದ ಕ್ರಮವನ್ನು ತಿರುಗಿಸಿ +4 ಪಡೆಯುವುದು."
          },
          "assessment": {
            "type": "single_choice",
            "correctChoiceId": "B",
            "choices": [
              {
                "id": "A",
                "label": {
                  "en": "4",
                  "kn": "4"
                }
              },
              {
                "id": "B",
                "label": {
                  "en": "−4",
                  "kn": "−4"
                }
              },
              {
                "id": "C",
                "label": {
                  "en": "14",
                  "kn": "14"
                }
              },
              {
                "id": "D",
                "label": {
                  "en": "−8",
                  "kn": "−8"
                }
              }
            ]
          },
          "retryItemId": "M10-AP-P02"
        },
        {
          "id": "M10-AP-P02",
          "version": 1,
          "stage": "practice",
          "objective": "common-difference",
          "marks": 1,
          "prompt": {
            "en": "Find the common difference of 12, 7, 2, −3, …",
            "kn": "12, 7, 2, −3, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯ ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸ ಕಂಡುಹಿಡಿಯಿರಿ."
          },
          "hints": [
            {
              "en": "Find the signed change as you move one term to the right.",
              "kn": "ಒಂದು ಪದದಿಂದ ಮುಂದಿನ ಪದಕ್ಕೆ ಹೋದಾಗ ಚಿಹ್ನೆಯೊಡನೆ ಆಗುವ ಬದಲಾವಣೆಯನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ."
            },
            {
              "en": "Compute 7 − 12. Check your result using 2 − 7.",
              "kn": "7 − 12 ಲೆಕ್ಕ ಮಾಡಿ. 2 − 7 ಬಳಸಿ ಉತ್ತರವನ್ನು ಪರಿಶೀಲಿಸಿ."
            }
          ],
          "solution": {
            "en": "7 − 12 = −5 and 2 − 7 = −5, so d = −5.",
            "kn": "7 − 12 = −5 ಮತ್ತು 2 − 7 = −5. ಆದ್ದರಿಂದ d = −5."
          },
          "commonError": {
            "en": "Entering 5 because the step size is 5. The sequence decreases.",
            "kn": "ಅಂತರ 5 ಎಂದು 5 ನಮೂದಿಸುವುದು. ಇಲ್ಲಿ ಪದಗಳು ಕಡಿಮೆಯಾಗುತ್ತಿವೆ."
          },
          "assessment": {
            "type": "number",
            "value": -5,
            "absoluteTolerance": 0
          }
        },
        {
          "id": "M10-AP-P03",
          "version": 1,
          "stage": "practice",
          "objective": "nth-term",
          "marks": 2,
          "prompt": {
            "en": "The first term is 7 and the common difference is 4. Find the 12th term.",
            "kn": "ಮೊದಲ ಪದ 7 ಮತ್ತು ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸ 4. 12ನೇ ಪದವನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ."
          },
          "hints": [
            {
              "en": "How many steps take you from term 1 to term 12?",
              "kn": "ಮೊದಲ ಪದದಿಂದ 12ನೇ ಪದಕ್ಕೆ ಹೋಗಲು ಎಷ್ಟು ಹೆಜ್ಜೆಗಳು ಬೇಕು?"
            },
            {
              "en": "Use aₙ = a + (n − 1)d with n = 12.",
              "kn": "n = 12 ಇಟ್ಟು aₙ = a + (n − 1)d ಸೂತ್ರವನ್ನು ಬಳಸಿ."
            }
          ],
          "solution": {
            "en": "There are 11 steps. a₁₂ = 7 + (12 − 1) × 4 = 7 + 44 = 51.",
            "kn": "11 ಹೆಜ್ಜೆಗಳಿವೆ. a₁₂ = 7 + (12 − 1) × 4 = 7 + 44 = 51."
          },
          "commonError": {
            "en": "Using 12 increments instead of 11.",
            "kn": "11ರ ಬದಲು 12 ಬಾರಿ ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸವನ್ನು ಸೇರಿಸುವುದು."
          },
          "assessment": {
            "type": "number",
            "value": 51,
            "absoluteTolerance": 0
          }
        },
        {
          "id": "M10-AP-P04",
          "version": 1,
          "stage": "practice",
          "objective": "term-position",
          "marks": 3,
          "prompt": {
            "en": "In 6, 10, 14, …, which term is 50? Show your method.",
            "kn": "6, 10, 14, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯಲ್ಲಿ 50 ಎಷ್ಟನೇ ಪದ? ಲೆಕ್ಕದ ಹಂತಗಳನ್ನು ತೋರಿಸಿ."
          },
          "hints": [
            {
              "en": "The first term is 6. Find d and write aₙ in terms of n.",
              "kn": "ಮೊದಲ ಪದ 6. d ಕಂಡುಹಿಡಿದು n ಬಳಸಿ aₙ ಬರೆಯಿರಿ."
            },
            {
              "en": "Set 6 + (n − 1) × 4 equal to 50. Solve for n.",
              "kn": "6 + (n − 1) × 4 = 50 ಎಂದು ಬರೆದು n ಕಂಡುಹಿಡಿಯಿರಿ."
            }
          ],
          "solution": {
            "en": "d = 4. From 6 + 4(n − 1) = 50, get 4(n − 1) = 44 and n − 1 = 11. Therefore n = 12. Substitution gives 6 + 44 = 50.",
            "kn": "d = 4. 6 + 4(n − 1) = 50 ಆದ್ದರಿಂದ 4(n − 1) = 44 ಮತ್ತು n − 1 = 11. ಹೀಗಾಗಿ n = 12. ಪರಿಶೀಲನೆ: 6 + 44 = 50."
          },
          "commonError": {
            "en": "Reporting 11, the number of increments, as the term position.",
            "kn": "11 ಎಂಬ ಹೆಚ್ಚಳಗಳ ಸಂಖ್ಯೆಯನ್ನೇ ಪದದ ಸ್ಥಾನ ಎಂದು ಬರೆಯುವುದು."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Writes d = 4 and the term equation.",
                  "kn": "d = 4 ಮತ್ತು ಪದದ ಸಮೀಕರಣವನ್ನು ಬರೆಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains n − 1 = 11.",
                  "kn": "n − 1 = 11 ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Concludes that 50 is the 12th term.",
                  "kn": "50 ಎಂಬುದು 12ನೇ ಪದ ಎಂದು ತೀರ್ಮಾನಿಸುತ್ತಾರೆ."
                }
              }
            ]
          }
        },
        {
          "id": "M10-AP-P05",
          "version": 1,
          "stage": "practice",
          "objective": "finite-sum",
          "marks": 3,
          "prompt": {
            "en": "Find the sum of the first eight terms of 2, 5, 8, … . Show your steps.",
            "kn": "2, 5, 8, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯ ಮೊದಲ ಎಂಟು ಪದಗಳ ಮೊತ್ತ ಕಂಡುಹಿಡಿಯಿರಿ. ಲೆಕ್ಕದ ಹಂತಗಳನ್ನು ತೋರಿಸಿ."
          },
          "hints": [
            {
              "en": "Find the eighth term using d = 3.",
              "kn": "d = 3 ಬಳಸಿ ಎಂಟನೇ ಪದವನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ."
            },
            {
              "en": "Use Sₙ = n(a + aₙ)/2.",
              "kn": "Sₙ = n(a + aₙ)/2 ಸೂತ್ರ ಬಳಸಿ."
            }
          ],
          "solution": {
            "en": "a₈ = 2 + 7 × 3 = 23. The sum is 8(2 + 23)/2 = 4 × 25 = 100.",
            "kn": "a₈ = 2 + 7 × 3 = 23. ಮೊತ್ತ 8(2 + 23)/2 = 4 × 25 = 100."
          },
          "commonError": {
            "en": "Giving 23, which is only the eighth term.",
            "kn": "ಎಂಟನೇ ಪದವಾದ 23ನ್ನೇ ಮೊತ್ತ ಎಂದು ಬರೆಯುವುದು."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Finds a₈ = 23.",
                  "kn": "a₈ = 23 ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Substitutes correctly in a valid sum formula.",
                  "kn": "ಮೊತ್ತದ ಸೂತ್ರದಲ್ಲಿ ಸರಿಯಾದ ಮೌಲ್ಯಗಳನ್ನು ಬಳಸುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains 100.",
                  "kn": "100 ಎಂಬ ಮೊತ್ತ ಪಡೆಯುತ್ತಾರೆ."
                }
              }
            ]
          }
        },
        {
          "id": "M10-AP-M01",
          "version": 1,
          "stage": "mock",
          "objective": "common-difference",
          "marks": 1,
          "prompt": {
            "en": "Find the common difference of 24, 19, 14, 9, …",
            "kn": "24, 19, 14, 9, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯ ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸ ಕಂಡುಹಿಡಿಯಿರಿ."
          },
          "hints": [
            {
              "en": "Look at successive terms in the given order.",
              "kn": "ಕೊಟ್ಟಿರುವ ಕ್ರಮದಲ್ಲಿ ಅನುಕ್ರಮ ಪದಗಳನ್ನು ನೋಡಿ."
            },
            {
              "en": "Compute 19 − 24.",
              "kn": "19 − 24 ಲೆಕ್ಕ ಮಾಡಿ."
            }
          ],
          "solution": {
            "en": "19 − 24 = −5 and 14 − 19 = −5. Thus d = −5.",
            "kn": "19 − 24 = −5 ಮತ್ತು 14 − 19 = −5. ಆದ್ದರಿಂದ d = −5."
          },
          "commonError": {
            "en": "Selecting +5 rather than −5.",
            "kn": "−5ರ ಬದಲು +5 ಆಯ್ಕೆ ಮಾಡುವುದು."
          },
          "assessment": {
            "type": "single_choice",
            "correctChoiceId": "C",
            "choices": [
              {
                "id": "A",
                "label": {
                  "en": "5",
                  "kn": "5"
                }
              },
              {
                "id": "B",
                "label": {
                  "en": "19",
                  "kn": "19"
                }
              },
              {
                "id": "C",
                "label": {
                  "en": "−5",
                  "kn": "−5"
                }
              },
              {
                "id": "D",
                "label": {
                  "en": "−10",
                  "kn": "−10"
                }
              }
            ]
          }
        },
        {
          "id": "M10-AP-M02",
          "version": 1,
          "stage": "mock",
          "objective": "nth-term",
          "marks": 2,
          "prompt": {
            "en": "Find the 15th term of 3, 8, 13, …",
            "kn": "3, 8, 13, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯ 15ನೇ ಪದವನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ."
          },
          "hints": [
            {
              "en": "Identify the first term and the common difference.",
              "kn": "ಮೊದಲ ಪದ ಮತ್ತು ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸವನ್ನು ಗುರುತಿಸಿ."
            },
            {
              "en": "The 15th term is 14 steps from the first term.",
              "kn": "15ನೇ ಪದವು ಮೊದಲ ಪದದಿಂದ 14 ಹೆಜ್ಜೆ ದೂರದಲ್ಲಿದೆ."
            }
          ],
          "solution": {
            "en": "a = 3 and d = 5. a₁₅ = 3 + 14 × 5 = 73.",
            "kn": "a = 3 ಮತ್ತು d = 5. a₁₅ = 3 + 14 × 5 = 73."
          },
          "commonError": {
            "en": "Using 15 increments and obtaining 78.",
            "kn": "15 ಬಾರಿ ಸಾಮಾನ್ಯ ವ್ಯತ್ಯಾಸವನ್ನು ಸೇರಿಸಿ 78 ಪಡೆಯುವುದು."
          },
          "assessment": {
            "type": "number",
            "value": 73,
            "absoluteTolerance": 0
          }
        },
        {
          "id": "M10-AP-M03",
          "version": 1,
          "stage": "mock",
          "objective": "term-position",
          "marks": 3,
          "prompt": {
            "en": "Which term of 4, 10, 16, … is 82? Show your reasoning.",
            "kn": "4, 10, 16, … ಈ ಸಮಾಂತರ ಶ್ರೇಢಿಯಲ್ಲಿ 82 ಎಷ್ಟನೇ ಪದ? ಲೆಕ್ಕದ ಹಂತಗಳನ್ನು ತೋರಿಸಿ."
          },
          "hints": [
            {
              "en": "Write the nth term using a = 4 and d = 6.",
              "kn": "a = 4 ಮತ್ತು d = 6 ಬಳಸಿ nನೇ ಪದವನ್ನು ಬರೆಯಿರಿ."
            },
            {
              "en": "Solve 4 + 6(n − 1) = 82.",
              "kn": "4 + 6(n − 1) = 82 ಸಮೀಕರಣವನ್ನು ಬಿಡಿಸಿ."
            }
          ],
          "solution": {
            "en": "4 + 6(n − 1) = 82 gives 6(n − 1) = 78, so n − 1 = 13 and n = 14. The 14th term is 82.",
            "kn": "4 + 6(n − 1) = 82 ಆದ್ದರಿಂದ 6(n − 1) = 78. ಹೀಗಾಗಿ n − 1 = 13 ಮತ್ತು n = 14. 14ನೇ ಪದ 82."
          },
          "commonError": {
            "en": "Stopping at n − 1 = 13.",
            "kn": "n − 1 = 13 ಹಂತದಲ್ಲಿಯೇ ನಿಲ್ಲಿಸುವುದು."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Sets up the correct term equation.",
                  "kn": "ಪದದ ಸರಿಯಾದ ಸಮೀಕರಣವನ್ನು ಬರೆಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Computes n − 1 = 13.",
                  "kn": "n − 1 = 13 ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Identifies the 14th term.",
                  "kn": "14ನೇ ಪದ ಎಂದು ಗುರುತಿಸುತ್ತಾರೆ."
                }
              }
            ]
          }
        },
        {
          "id": "M10-AP-M04",
          "version": 1,
          "stage": "mock",
          "objective": "finite-sum",
          "marks": 4,
          "prompt": {
            "en": "A community hall has 12 rows of chairs. The first row has 14 chairs and each next row has 3 more than the previous row. How many chairs are there in all? Show your method.",
            "kn": "ಸಮುದಾಯ ಭವನದಲ್ಲಿ ಕುರ್ಚಿಗಳ 12 ಸಾಲುಗಳಿವೆ. ಮೊದಲ ಸಾಲಿನಲ್ಲಿ 14 ಕುರ್ಚಿಗಳಿವೆ. ನಂತರದ ಪ್ರತಿ ಸಾಲಿನಲ್ಲಿ ಹಿಂದಿನ ಸಾಲಿಗಿಂತ 3 ಕುರ್ಚಿಗಳು ಹೆಚ್ಚಿವೆ. ಒಟ್ಟು ಎಷ್ಟು ಕುರ್ಚಿಗಳಿವೆ? ಲೆಕ್ಕದ ಹಂತಗಳನ್ನು ತೋರಿಸಿ."
          },
          "hints": [
            {
              "en": "Treat the number of chairs in each row as one term of an arithmetic progression.",
              "kn": "ಪ್ರತಿ ಸಾಲಿನ ಕುರ್ಚಿಗಳ ಸಂಖ್ಯೆಯನ್ನು ಸಮಾಂತರ ಶ್ರೇಢಿಯ ಒಂದು ಪದವೆಂದು ಪರಿಗಣಿಸಿ."
            },
            {
              "en": "Find the last row count with a₁₂ = 14 + 11 × 3, then use the sum formula.",
              "kn": "a₁₂ = 14 + 11 × 3 ಬಳಸಿ ಕೊನೆಯ ಸಾಲಿನ ಸಂಖ್ಯೆಯನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ. ನಂತರ ಮೊತ್ತದ ಸೂತ್ರವನ್ನು ಬಳಸಿ."
            }
          ],
          "solution": {
            "en": "Here a = 14, d = 3, n = 12. Row 12 has 14 + 11 × 3 = 47 chairs. Total = 12(14 + 47)/2 = 6 × 61 = 366 chairs.",
            "kn": "ಇಲ್ಲಿ a = 14, d = 3, n = 12. 12ನೇ ಸಾಲಿನಲ್ಲಿ 14 + 11 × 3 = 47 ಕುರ್ಚಿಗಳಿವೆ. ಒಟ್ಟು = 12(14 + 47)/2 = 6 × 61 = 366 ಕುರ್ಚಿಗಳು."
          },
          "commonError": {
            "en": "Reporting 47, the number of chairs in the last row, as the total.",
            "kn": "ಕೊನೆಯ ಸಾಲಿನ 47 ಕುರ್ಚಿಗಳನ್ನೇ ಒಟ್ಟು ಎಂದು ಬರೆಯುವುದು."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Identifies a = 14, d = 3, and n = 12.",
                  "kn": "a = 14, d = 3 ಮತ್ತು n = 12 ಎಂದು ಗುರುತಿಸುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Computes 47 for the last row.",
                  "kn": "ಕೊನೆಯ ಸಾಲಿಗೆ 47 ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Uses a valid sum expression, such as 12(14 + 47)/2.",
                  "kn": "12(14 + 47)/2 ಅಥವಾ ಸಮಾನವಾದ ಸರಿಯಾದ ಮೊತ್ತದ ವ್ಯಂಜಕವನ್ನು ಬಳಸುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Concludes 366 chairs.",
                  "kn": "ಒಟ್ಟು 366 ಕುರ್ಚಿಗಳು ಎಂದು ಬರೆಯುತ್ತಾರೆ."
                }
              }
            ]
          }
        }
      ]
    },
    {
      "id": "JH-SAMPLE-PUC2-ACC",
      "grade": "ii_puc",
      "stream": "commerce",
      "subject": {
        "en": "Accountancy",
        "kn": "ಲೆಕ್ಕಶಾಸ್ತ್ರ"
      },
      "topic": {
        "en": "Partnership accounts and appropriation of profit",
        "kn": "ಪಾಲುದಾರಿಕೆ ಲೆಕ್ಕಗಳು ಮತ್ತು ಲಾಭದ ವಿನಿಯೋಗ"
      },
      "objectives": [
        {
          "id": "appropriation-sequence",
          "label": {
            "en": "Apply adjustments in the correct order",
            "kn": "ಹೊಂದಾಣಿಕೆಗಳನ್ನು ಸರಿಯಾದ ಕ್ರಮದಲ್ಲಿ ಮಾಡುವುದು"
          }
        },
        {
          "id": "capital-interest",
          "label": {
            "en": "Calculate time-apportioned interest on capital",
            "kn": "ಅವಧಿಗೆ ಅನುಗುಣವಾಗಿ ಬಂಡವಾಳದ ಮೇಲಿನ ಬಡ್ಡಿ ಲೆಕ್ಕ ಹಾಕುವುದು"
          }
        },
        {
          "id": "residual-sharing",
          "label": {
            "en": "Share residual profit in a given ratio",
            "kn": "ಉಳಿಕೆ ಲಾಭವನ್ನು ಕೊಟ್ಟ ಅನುಪಾತದಲ್ಲಿ ಹಂಚುವುದು"
          }
        },
        {
          "id": "drawings-interest",
          "label": {
            "en": "Identify the effect of interest on drawings",
            "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿಯ ಪರಿಣಾಮ ಗುರುತಿಸುವುದು"
          }
        }
      ],
      "practice": {
        "suggestedMinutes": 15,
        "itemIds": [
          "PUC2-ACC-P01",
          "PUC2-ACC-P02",
          "PUC2-ACC-P03",
          "PUC2-ACC-P04",
          "PUC2-ACC-P05"
        ],
        "reveal": "after_attempt_or_stuck",
        "hintsAvailable": true
      },
      "mock": {
        "suggestedMinutes": 15,
        "itemIds": [
          "PUC2-ACC-M01",
          "PUC2-ACC-M02",
          "PUC2-ACC-M03",
          "PUC2-ACC-M04"
        ],
        "timer": "optional",
        "answerKeyReveal": "after_submit",
        "hintsAvailableBeforeSubmit": false,
        "markPerObjectiveItem": "all_or_nothing",
        "maxMarks": 10
      },
      "items": [
        {
          "id": "PUC2-ACC-P01",
          "version": 1,
          "stage": "practice",
          "objective": "appropriation-sequence",
          "marks": 1,
          "prompt": {
            "en": "The partnership deed provides a salary to one partner. The firm has sufficient profit. When is the salary deducted when calculating the partners’ residual profit shares?",
            "kn": "ಪಾಲುದಾರಿಕೆ ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಒಬ್ಬ ಪಾಲುದಾರರಿಗೆ ವೇತನ ನೀಡಬೇಕು. ಸಂಸ್ಥೆಗೆ ಸಾಕಷ್ಟು ಲಾಭವಿದೆ. ಪಾಲುದಾರರ ಉಳಿಕೆ ಲಾಭದ ಪಾಲನ್ನು ಲೆಕ್ಕ ಹಾಕುವಾಗ ವೇತನವನ್ನು ಯಾವಾಗ ಕಳೆಯಬೇಕು?"
          },
          "hints": [
            {
              "en": "Separate the agreed salary from the amount that will be shared in the profit-sharing ratio.",
              "kn": "ಒಪ್ಪಿದ ವೇತನ ಮತ್ತು ಲಾಭ ಹಂಚಿಕೆಯ ಅನುಪಾತದಲ್ಲಿ ಹಂಚಬೇಕಾದ ಮೊತ್ತವನ್ನು ಪ್ರತ್ಯೇಕಿಸಿ."
            },
            {
              "en": "Deduct the agreed salary from available profit before multiplying by the ratio fractions.",
              "kn": "ಅನುಪಾತದ ಭಿನ್ನರಾಶಿಗಳಿಂದ ಗುಣಿಸುವ ಮೊದಲು ಲಭ್ಯ ಲಾಭದಿಂದ ಒಪ್ಪಿದ ವೇತನವನ್ನು ಕಳೆಯಿರಿ."
            }
          ],
          "solution": {
            "en": "The partner’s salary is an appropriation in this problem. Deduct it from available profit first, then share the balance in the profit-sharing ratio.",
            "kn": "ಈ ಪ್ರಶ್ನೆಯಲ್ಲಿ ಪಾಲುದಾರರ ವೇತನವು ಲಾಭದ ವಿನಿಯೋಗವಾಗಿದೆ. ಮೊದಲು ಅದನ್ನು ಲಭ್ಯ ಲಾಭದಿಂದ ಕಳೆದು, ಉಳಿಕೆಯನ್ನು ಲಾಭ ಹಂಚಿಕೆಯ ಅನುಪಾತದಲ್ಲಿ ಹಂಚಬೇಕು."
          },
          "commonError": {
            "en": "Splitting the full profit first and forgetting to deduct the agreed salary.",
            "kn": "ಒಪ್ಪಿದ ವೇತನವನ್ನು ಕಳೆಯದೆ ಪೂರ್ಣ ಲಾಭವನ್ನು ಮೊದಲು ಹಂಚುವುದು."
          },
          "assessment": {
            "type": "single_choice",
            "correctChoiceId": "B",
            "choices": [
              {
                "id": "A",
                "label": {
                  "en": "After splitting the remaining profit",
                  "kn": "ಉಳಿಕೆ ಲಾಭವನ್ನು ಹಂಚಿದ ನಂತರ"
                }
              },
              {
                "id": "B",
                "label": {
                  "en": "Before splitting the remaining profit",
                  "kn": "ಉಳಿಕೆ ಲಾಭವನ್ನು ಹಂಚುವ ಮೊದಲು"
                }
              },
              {
                "id": "C",
                "label": {
                  "en": "Only when the firm makes a loss",
                  "kn": "ಸಂಸ್ಥೆಗೆ ನಷ್ಟವಾದಾಗ ಮಾತ್ರ"
                }
              },
              {
                "id": "D",
                "label": {
                  "en": "It is never deducted",
                  "kn": "ಅದನ್ನು ಎಂದಿಗೂ ಕಳೆಯುವುದಿಲ್ಲ"
                }
              }
            ]
          }
        },
        {
          "id": "PUC2-ACC-P02",
          "version": 1,
          "stage": "practice",
          "objective": "capital-interest",
          "marks": 2,
          "prompt": {
            "en": "The deed provides interest on capital at 8% per annum. Asha’s capital is ₹75,000 for the whole year. The firm has sufficient profit. Calculate her interest on capital in rupees.",
            "kn": "ಪಾಲುದಾರಿಕೆ ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಬಂಡವಾಳದ ಮೇಲೆ ವಾರ್ಷಿಕ 8% ಬಡ್ಡಿ ನೀಡಬೇಕು. ಪೂರ್ಣ ವರ್ಷ ಆಶಾ ಅವರ ಬಂಡವಾಳ ₹75,000 ಆಗಿದೆ. ಸಂಸ್ಥೆಗೆ ಸಾಕಷ್ಟು ಲಾಭವಿದೆ. ಬಂಡವಾಳದ ಮೇಲಿನ ಅವರ ಬಡ್ಡಿಯನ್ನು ರೂಪಾಯಿಗಳಲ್ಲಿ ಲೆಕ್ಕ ಹಾಕಿ."
          },
          "hints": [
            {
              "en": "Express 8% as a fraction out of 100.",
              "kn": "8% ಅನ್ನು 100ರ ಭಿನ್ನರಾಶಿಯಾಗಿ ಬರೆಯಿರಿ."
            },
            {
              "en": "Multiply ₹75,000 by 8/100 for one year.",
              "kn": "ಒಂದು ವರ್ಷಕ್ಕೆ ₹75,000 ಅನ್ನು 8/100ರಿಂದ ಗುಣಿಸಿ."
            }
          ],
          "solution": {
            "en": "Interest = ₹75,000 × 8/100 × 1 = ₹6,000.",
            "kn": "ಬಡ್ಡಿ = ₹75,000 × 8/100 × 1 = ₹6,000."
          },
          "commonError": {
            "en": "Treating 8% as the multiplier 8.",
            "kn": "8% ಅನ್ನು 8 ಎಂಬ ಗುಣಕವಾಗಿ ಬಳಸುವುದು."
          },
          "assessment": {
            "type": "number",
            "value": 6000,
            "absoluteTolerance": 0,
            "displayCurrency": "INR"
          },
          "retryItemId": "PUC2-ACC-P03"
        },
        {
          "id": "PUC2-ACC-P03",
          "version": 1,
          "stage": "practice",
          "objective": "capital-interest",
          "marks": 2,
          "prompt": {
            "en": "The deed allows interest on capital at 10% per annum and the firm has sufficient profit. A partner adds ₹40,000 and it stays invested for exactly six months until year-end. Calculate the interest on this addition only, in rupees.",
            "kn": "ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಬಂಡವಾಳದ ಮೇಲೆ ವಾರ್ಷಿಕ 10% ಬಡ್ಡಿ ನೀಡಬೇಕು ಮತ್ತು ಸಂಸ್ಥೆಗೆ ಸಾಕಷ್ಟು ಲಾಭವಿದೆ. ಒಬ್ಬ ಪಾಲುದಾರರು ₹40,000 ಹೆಚ್ಚುವರಿ ಬಂಡವಾಳ ಹೂಡುತ್ತಾರೆ. ಅದು ಲೆಕ್ಕವರ್ಷದ ಅಂತ್ಯದವರೆಗೆ ಸರಿಯಾಗಿ ಆರು ತಿಂಗಳು ಹೂಡಿಕೆಯಾಗಿರುತ್ತದೆ. ಈ ಹೆಚ್ಚುವರಿ ಮೊತ್ತದ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಮಾತ್ರ ರೂಪಾಯಿಗಳಲ್ಲಿ ಕಂಡುಹಿಡಿಯಿರಿ."
          },
          "hints": [
            {
              "en": "Write six months as a fraction of a year.",
              "kn": "ಆರು ತಿಂಗಳನ್ನು ಒಂದು ವರ್ಷದ ಭಿನ್ನರಾಶಿಯಾಗಿ ಬರೆಯಿರಿ."
            },
            {
              "en": "Compute ₹40,000 × 10/100 × 6/12.",
              "kn": "₹40,000 × 10/100 × 6/12 ಲೆಕ್ಕ ಹಾಕಿ."
            }
          ],
          "solution": {
            "en": "Full-year interest would be ₹4,000. For six months, ₹4,000 × 6/12 = ₹2,000.",
            "kn": "ಪೂರ್ಣ ವರ್ಷದ ಬಡ್ಡಿ ₹4,000. ಆರು ತಿಂಗಳಿಗೆ ₹4,000 × 6/12 = ₹2,000."
          },
          "commonError": {
            "en": "Using ₹4,000 and overlooking the six-month investment period.",
            "kn": "ಆರು ತಿಂಗಳ ಹೂಡಿಕೆಯ ಅವಧಿಯನ್ನು ಗಮನಿಸದೆ ₹4,000 ಬಳಸುವುದು."
          },
          "assessment": {
            "type": "number",
            "value": 2000,
            "absoluteTolerance": 0,
            "displayCurrency": "INR"
          }
        },
        {
          "id": "PUC2-ACC-P04",
          "version": 1,
          "stage": "practice",
          "objective": "residual-sharing",
          "marks": 3,
          "prompt": {
            "en": "Profit before appropriation is ₹50,000. The deed allows Asha a salary of ₹8,000 and divides the remaining profit between Asha and Ravi in the ratio 3:2. There are no other adjustments. Compute the remaining profit and each partner’s share of that balance.",
            "kn": "ಲಾಭದ ವಿನಿಯೋಗಕ್ಕೆ ಮುಂಚಿನ ಲಾಭ ₹50,000. ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಆಶಾ ಅವರಿಗೆ ₹8,000 ವೇತನ ನೀಡಬೇಕು. ಉಳಿಕೆ ಲಾಭವನ್ನು ಆಶಾ ಮತ್ತು ರವಿ ನಡುವೆ 3:2 ಅನುಪಾತದಲ್ಲಿ ಹಂಚಬೇಕು. ಬೇರೆ ಹೊಂದಾಣಿಕೆಗಳಿಲ್ಲ. ಉಳಿಕೆ ಲಾಭ ಮತ್ತು ಅದರಲ್ಲಿ ಪ್ರತಿ ಪಾಲುದಾರರ ಪಾಲನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ."
          },
          "hints": [
            {
              "en": "Subtract the salary before applying the ratio.",
              "kn": "ಅನುಪಾತದಲ್ಲಿ ಹಂಚುವ ಮೊದಲು ವೇತನವನ್ನು ಕಳೆಯಿರಿ."
            },
            {
              "en": "The ratio 3:2 has five parts. Use 3/5 and 2/5 of the balance.",
              "kn": "3:2 ಅನುಪಾತದಲ್ಲಿ ಒಟ್ಟು ಐದು ಭಾಗಗಳಿವೆ. ಉಳಿಕೆಯನ್ನು 3/5 ಮತ್ತು 2/5ರಂತೆ ಹಂಚಿ."
            }
          ],
          "solution": {
            "en": "Balance = ₹50,000 − ₹8,000 = ₹42,000. Asha’s share of the balance = ₹42,000 × 3/5 = ₹25,200. Ravi’s share = ₹42,000 × 2/5 = ₹16,800. Asha’s ₹8,000 salary is separate from her residual share.",
            "kn": "ಉಳಿಕೆ = ₹50,000 − ₹8,000 = ₹42,000. ಉಳಿಕೆಯಲ್ಲಿ ಆಶಾ ಅವರ ಪಾಲು ₹42,000 × 3/5 = ₹25,200. ರವಿ ಅವರ ಪಾಲು ₹42,000 × 2/5 = ₹16,800. ಆಶಾ ಅವರ ₹8,000 ವೇತನವು ಉಳಿಕೆ ಲಾಭದ ಪಾಲಿನಿಂದ ಪ್ರತ್ಯೇಕವಾಗಿದೆ."
          },
          "commonError": {
            "en": "Reporting ₹33,200 as Asha’s share of the balance. That figure includes salary.",
            "kn": "₹33,200 ಅನ್ನು ಉಳಿಕೆ ಲಾಭದಲ್ಲಿ ಆಶಾ ಅವರ ಪಾಲು ಎಂದು ಬರೆಯುವುದು. ಆ ಮೊತ್ತದಲ್ಲಿ ವೇತನವೂ ಸೇರಿದೆ."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹42,000 residual profit.",
                  "kn": "ಉಳಿಕೆ ಲಾಭ ₹42,000 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹25,200 for Asha’s residual share.",
                  "kn": "ಉಳಿಕೆ ಲಾಭದಲ್ಲಿ ಆಶಾ ಅವರ ಪಾಲು ₹25,200 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹16,800 for Ravi’s residual share.",
                  "kn": "ಉಳಿಕೆ ಲಾಭದಲ್ಲಿ ರವಿ ಅವರ ಪಾಲು ₹16,800 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              }
            ]
          }
        },
        {
          "id": "PUC2-ACC-P05",
          "version": 1,
          "stage": "practice",
          "objective": "drawings-interest",
          "marks": 3,
          "prompt": {
            "en": "Profit before appropriation is ₹36,000. The deed provides ₹1,200 interest on drawings to be charged to a partner and ₹3,000 total interest on partners’ capital. No other adjustments apply. Calculate the profit available for sharing.",
            "kn": "ಲಾಭದ ವಿನಿಯೋಗಕ್ಕೆ ಮುಂಚಿನ ಲಾಭ ₹36,000. ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಒಬ್ಬ ಪಾಲುದಾರರ ಹಿಂಪಡೆತಗಳ ಮೇಲೆ ₹1,200 ಬಡ್ಡಿ ವಿಧಿಸಬೇಕು ಮತ್ತು ಪಾಲುದಾರರ ಬಂಡವಾಳದ ಮೇಲೆ ಒಟ್ಟು ₹3,000 ಬಡ್ಡಿ ನೀಡಬೇಕು. ಬೇರೆ ಹೊಂದಾಣಿಕೆಗಳಿಲ್ಲ. ಹಂಚಿಕೆಗೆ ಲಭ್ಯವಿರುವ ಲಾಭವನ್ನು ಲೆಕ್ಕ ಹಾಕಿ."
          },
          "hints": [
            {
              "en": "The interest charged to a partner on drawings is an amount due to the firm.",
              "kn": "ಪಾಲುದಾರರ ಹಿಂಪಡೆತಗಳ ಮೇಲೆ ವಿಧಿಸುವ ಬಡ್ಡಿಯು ಸಂಸ್ಥೆಗೆ ಬರಬೇಕಾದ ಮೊತ್ತ."
            },
            {
              "en": "Add interest on drawings and subtract interest on capital.",
              "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಸೇರಿಸಿ ಮತ್ತು ಬಂಡವಾಳದ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಕಳೆಯಿರಿ."
            }
          ],
          "solution": {
            "en": "Amount available before capital interest = ₹36,000 + ₹1,200 = ₹37,200. After deducting ₹3,000 interest on capital, the profit available for sharing is ₹34,200.",
            "kn": "ಬಂಡವಾಳದ ಬಡ್ಡಿಯನ್ನು ಕಳೆಯುವ ಮುಂಚಿನ ಮೊತ್ತ = ₹36,000 + ₹1,200 = ₹37,200. ಬಂಡವಾಳದ ಮೇಲಿನ ₹3,000 ಬಡ್ಡಿಯನ್ನು ಕಳೆದ ನಂತರ ಹಂಚಿಕೆಗೆ ಲಭ್ಯ ಲಾಭ ₹34,200."
          },
          "commonError": {
            "en": "Subtracting both amounts. The interest on drawings increases the amount available for appropriation.",
            "kn": "ಎರಡೂ ಮೊತ್ತಗಳನ್ನು ಕಳೆಯುವುದು. ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿ ವಿನಿಯೋಗಕ್ಕೆ ಲಭ್ಯ ಮೊತ್ತವನ್ನು ಹೆಚ್ಚಿಸುತ್ತದೆ."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Adds ₹1,200 interest on drawings.",
                  "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ₹1,200 ಬಡ್ಡಿಯನ್ನು ಸೇರಿಸುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Deducts ₹3,000 interest on capital.",
                  "kn": "ಬಂಡವಾಳದ ಮೇಲಿನ ₹3,000 ಬಡ್ಡಿಯನ್ನು ಕಳೆಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹34,200.",
                  "kn": "₹34,200 ಎಂಬ ಉತ್ತರ ಪಡೆಯುತ್ತಾರೆ."
                }
              }
            ]
          }
        },
        {
          "id": "PUC2-ACC-M01",
          "version": 1,
          "stage": "mock",
          "objective": "drawings-interest",
          "marks": 1,
          "prompt": {
            "en": "Which amount is added to available profit in these appropriation calculations?",
            "kn": "ಈ ಲಾಭದ ವಿನಿಯೋಗ ಲೆಕ್ಕದಲ್ಲಿ ಯಾವ ಮೊತ್ತವನ್ನು ಲಭ್ಯ ಲಾಭಕ್ಕೆ ಸೇರಿಸಲಾಗುತ್ತದೆ?"
          },
          "hints": [
            {
              "en": "Look for an amount charged to a partner.",
              "kn": "ಪಾಲುದಾರರಿಗೆ ವಿಧಿಸುವ ಮೊತ್ತವನ್ನು ಗುರುತಿಸಿ."
            },
            {
              "en": "Interest charged on drawings is due to the firm.",
              "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲೆ ವಿಧಿಸುವ ಬಡ್ಡಿಯು ಸಂಸ್ಥೆಗೆ ಬರಬೇಕಾದ ಮೊತ್ತ."
            }
          ],
          "solution": {
            "en": "Interest on drawings is added. Agreed partner salary and interest on capital reduce the residual profit available for sharing.",
            "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಸೇರಿಸಲಾಗುತ್ತದೆ. ಪಾಲುದಾರರ ಒಪ್ಪಿದ ವೇತನ ಮತ್ತು ಬಂಡವಾಳದ ಮೇಲಿನ ಬಡ್ಡಿಯು ಹಂಚಿಕೆಗೆ ಲಭ್ಯವಿರುವ ಉಳಿಕೆ ಲಾಭವನ್ನು ಕಡಿಮೆ ಮಾಡುತ್ತವೆ."
          },
          "commonError": {
            "en": "Confusing interest on drawings with interest on capital.",
            "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿ ಮತ್ತು ಬಂಡವಾಳದ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಗೊಂದಲ ಮಾಡಿಕೊಳ್ಳುವುದು."
          },
          "assessment": {
            "type": "single_choice",
            "correctChoiceId": "C",
            "choices": [
              {
                "id": "A",
                "label": {
                  "en": "Partner’s salary",
                  "kn": "ಪಾಲುದಾರರ ವೇತನ"
                }
              },
              {
                "id": "B",
                "label": {
                  "en": "Interest on capital",
                  "kn": "ಬಂಡವಾಳದ ಮೇಲಿನ ಬಡ್ಡಿ"
                }
              },
              {
                "id": "C",
                "label": {
                  "en": "Interest on drawings",
                  "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿ"
                }
              },
              {
                "id": "D",
                "label": {
                  "en": "Partner’s residual profit share",
                  "kn": "ಪಾಲುದಾರರ ಉಳಿಕೆ ಲಾಭದ ಪಾಲು"
                }
              }
            ]
          }
        },
        {
          "id": "PUC2-ACC-M02",
          "version": 1,
          "stage": "mock",
          "objective": "capital-interest",
          "marks": 2,
          "prompt": {
            "en": "The deed allows interest on capital at 8% per annum. A partner’s ₹90,000 was invested for nine months. The firm has sufficient profit. Calculate the interest in rupees.",
            "kn": "ಪಾಲುದಾರಿಕೆ ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಬಂಡವಾಳದ ಮೇಲೆ ವಾರ್ಷಿಕ 8% ಬಡ್ಡಿ ನೀಡಬೇಕು. ಒಬ್ಬ ಪಾಲುದಾರರ ₹90,000 ಬಂಡವಾಳ ಒಂಬತ್ತು ತಿಂಗಳು ಹೂಡಿಕೆಯಾಗಿತ್ತು. ಸಂಸ್ಥೆಗೆ ಸಾಕಷ್ಟು ಲಾಭವಿದೆ. ಬಡ್ಡಿಯನ್ನು ರೂಪಾಯಿಗಳಲ್ಲಿ ಲೆಕ್ಕ ಹಾಕಿ."
          },
          "hints": [
            {
              "en": "Use nine-twelfths of one year.",
              "kn": "ಒಂದು ವರ್ಷದ 9/12 ಭಾಗವನ್ನು ಬಳಸಿ."
            },
            {
              "en": "Compute ₹90,000 × 8/100 × 9/12.",
              "kn": "₹90,000 × 8/100 × 9/12 ಲೆಕ್ಕ ಹಾಕಿ."
            }
          ],
          "solution": {
            "en": "Full-year interest would be ₹7,200. For nine months the interest is ₹7,200 × 9/12 = ₹5,400.",
            "kn": "ಪೂರ್ಣ ವರ್ಷದ ಬಡ್ಡಿ ₹7,200. ಒಂಬತ್ತು ತಿಂಗಳ ಬಡ್ಡಿ ₹7,200 × 9/12 = ₹5,400."
          },
          "commonError": {
            "en": "Using the full-year interest of ₹7,200.",
            "kn": "ಪೂರ್ಣ ವರ್ಷದ ₹7,200 ಬಡ್ಡಿಯನ್ನೇ ಉತ್ತರವಾಗಿ ಬಳಸುವುದು."
          },
          "assessment": {
            "type": "number",
            "value": 5400,
            "absoluteTolerance": 0,
            "displayCurrency": "INR"
          }
        },
        {
          "id": "PUC2-ACC-M03",
          "version": 1,
          "stage": "mock",
          "objective": "residual-sharing",
          "marks": 3,
          "prompt": {
            "en": "Profit before appropriation is ₹38,000. Meena is entitled to a ₹6,000 salary under the deed. Meena and Kareem share the remaining profit in the ratio 5:3. There are no other adjustments. Calculate the remaining profit and both partners’ shares of that balance.",
            "kn": "ಲಾಭದ ವಿನಿಯೋಗಕ್ಕೆ ಮುಂಚಿನ ಲಾಭ ₹38,000. ಪಾಲುದಾರಿಕೆ ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಮೀನಾ ಅವರಿಗೆ ₹6,000 ವೇತನ ನೀಡಬೇಕು. ಮೀನಾ ಮತ್ತು ಕರೀಮ್ ಉಳಿಕೆ ಲಾಭವನ್ನು 5:3 ಅನುಪಾತದಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳುತ್ತಾರೆ. ಬೇರೆ ಹೊಂದಾಣಿಕೆಗಳಿಲ್ಲ. ಉಳಿಕೆ ಲಾಭ ಮತ್ತು ಅದರಲ್ಲಿ ಇಬ್ಬರು ಪಾಲುದಾರರ ಪಾಲನ್ನು ಲೆಕ್ಕ ಹಾಕಿ."
          },
          "hints": [
            {
              "en": "Deduct the full salary first.",
              "kn": "ಮೊದಲು ಪೂರ್ಣ ವೇತನವನ್ನು ಕಳೆಯಿರಿ."
            },
            {
              "en": "Divide the remaining amount into eight parts. Identify five parts and three parts.",
              "kn": "ಉಳಿಕೆ ಮೊತ್ತವನ್ನು ಎಂಟು ಭಾಗಗಳಾಗಿ ವಿಂಗಡಿಸಿ. ಐದು ಭಾಗ ಮತ್ತು ಮೂರು ಭಾಗಗಳ ಮೌಲ್ಯ ಕಂಡುಹಿಡಿಯಿರಿ."
            }
          ],
          "solution": {
            "en": "Balance = ₹38,000 − ₹6,000 = ₹32,000. Meena’s share of the balance = ₹32,000 × 5/8 = ₹20,000. Kareem’s share = ₹32,000 × 3/8 = ₹12,000.",
            "kn": "ಉಳಿಕೆ = ₹38,000 − ₹6,000 = ₹32,000. ಉಳಿಕೆಯಲ್ಲಿ ಮೀನಾ ಅವರ ಪಾಲು ₹32,000 × 5/8 = ₹20,000. ಕರೀಮ್ ಅವರ ಪಾಲು ₹32,000 × 3/8 = ₹12,000."
          },
          "commonError": {
            "en": "Applying 5:3 directly to ₹38,000.",
            "kn": "₹38,000 ಮೊತ್ತವನ್ನೇ ನೇರವಾಗಿ 5:3 ಅನುಪಾತದಲ್ಲಿ ಹಂಚುವುದು."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹32,000 residual profit.",
                  "kn": "ಉಳಿಕೆ ಲಾಭ ₹32,000 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹20,000 for Meena.",
                  "kn": "ಮೀನಾ ಅವರ ಪಾಲು ₹20,000 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains ₹12,000 for Kareem.",
                  "kn": "ಕರೀಮ್ ಅವರ ಪಾಲು ₹12,000 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              }
            ]
          }
        },
        {
          "id": "PUC2-ACC-M04",
          "version": 1,
          "stage": "mock",
          "objective": "appropriation-sequence",
          "marks": 4,
          "prompt": {
            "en": "Net profit before appropriation and before adding interest on drawings is ₹60,000. Interest on drawings is ₹2,000. The deed allows total interest on capital of ₹6,000 and a partner’s salary of ₹8,000. A and B share the balance in the ratio 3:1. No other adjustments apply. Show the calculation of the balance and each partner’s residual share.",
            "kn": "ಲಾಭದ ವಿನಿಯೋಗ ಮತ್ತು ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಸೇರಿಸುವ ಮುಂಚಿನ ನಿವ್ವಳ ಲಾಭ ₹60,000. ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿ ₹2,000. ಪಾಲುದಾರಿಕೆ ಒಪ್ಪಂದದ ಪ್ರಕಾರ ಬಂಡವಾಳದ ಮೇಲಿನ ಒಟ್ಟು ಬಡ್ಡಿ ₹6,000 ಮತ್ತು ಒಬ್ಬ ಪಾಲುದಾರರ ವೇತನ ₹8,000. A ಮತ್ತು B ಉಳಿಕೆ ಲಾಭವನ್ನು 3:1 ಅನುಪಾತದಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳುತ್ತಾರೆ. ಬೇರೆ ಹೊಂದಾಣಿಕೆಗಳಿಲ್ಲ. ಉಳಿಕೆ ಲಾಭ ಮತ್ತು ಅದರಲ್ಲಿ ಪ್ರತಿ ಪಾಲುದಾರರ ಪಾಲನ್ನು ಲೆಕ್ಕ ಹಾಕಿ, ಹಂತಗಳನ್ನು ತೋರಿಸಿ."
          },
          "hints": [
            {
              "en": "Classify each adjustment as an addition to or deduction from available profit.",
              "kn": "ಪ್ರತಿ ಹೊಂದಾಣಿಕೆಯನ್ನು ಲಭ್ಯ ಲಾಭಕ್ಕೆ ಸೇರಿಸಬೇಕೇ ಅಥವಾ ಕಳೆಯಬೇಕೇ ಎಂದು ವರ್ಗೀಕರಿಸಿ."
            },
            {
              "en": "Start with ₹60,000 + ₹2,000 − ₹6,000 − ₹8,000. Then use 3/4 and 1/4 of the result.",
              "kn": "₹60,000 + ₹2,000 − ₹6,000 − ₹8,000 ಲೆಕ್ಕದಿಂದ ಪ್ರಾರಂಭಿಸಿ. ನಂತರ ಉತ್ತರದ 3/4 ಮತ್ತು 1/4 ಭಾಗಗಳನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ."
            }
          ],
          "solution": {
            "en": "Add ₹2,000 interest on drawings to obtain ₹62,000. Deduct ₹6,000 capital interest and ₹8,000 salary to obtain ₹48,000. A receives ₹48,000 × 3/4 = ₹36,000 of the balance. B receives ₹48,000 × 1/4 = ₹12,000.",
            "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ₹2,000 ಬಡ್ಡಿಯನ್ನು ಸೇರಿಸಿದಾಗ ₹62,000 ಬರುತ್ತದೆ. ಬಂಡವಾಳದ ಮೇಲಿನ ₹6,000 ಬಡ್ಡಿ ಮತ್ತು ₹8,000 ವೇತನ ಕಳೆದಾಗ ₹48,000 ಉಳಿಯುತ್ತದೆ. ಉಳಿಕೆಯಲ್ಲಿ A ಅವರ ಪಾಲು ₹48,000 × 3/4 = ₹36,000. B ಅವರ ಪಾಲು ₹48,000 × 1/4 = ₹12,000."
          },
          "commonError": {
            "en": "Deducting interest on drawings or adding the salary back to a residual profit share.",
            "kn": "ಹಿಂಪಡೆತಗಳ ಮೇಲಿನ ಬಡ್ಡಿಯನ್ನು ಕಳೆಯುವುದು ಅಥವಾ ಉಳಿಕೆ ಲಾಭದ ಪಾಲಿಗೆ ವೇತನವನ್ನು ಮತ್ತೆ ಸೇರಿಸುವುದು."
          },
          "assessment": {
            "type": "self_mark",
            "rubric": [
              {
                "marks": 1,
                "criterion": {
                  "en": "Adds ₹2,000 to obtain ₹62,000.",
                  "kn": "₹2,000 ಸೇರಿಸಿ ₹62,000 ಪಡೆಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Deducts both appropriations to obtain ₹48,000.",
                  "kn": "ಎರಡೂ ವಿನಿಯೋಗಗಳನ್ನು ಕಳೆದು ₹48,000 ಪಡೆಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains A’s residual share of ₹36,000.",
                  "kn": "ಉಳಿಕೆಯಲ್ಲಿ A ಅವರ ಪಾಲು ₹36,000 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              },
              {
                "marks": 1,
                "criterion": {
                  "en": "Obtains B’s residual share of ₹12,000.",
                  "kn": "ಉಳಿಕೆಯಲ್ಲಿ B ಅವರ ಪಾಲು ₹12,000 ಎಂದು ಕಂಡುಹಿಡಿಯುತ್ತಾರೆ."
                }
              }
            ]
          }
        }
      ]
    }
  ]
} as SamplePackBundle;

export function getPackById(id: string): StudyPack | undefined {
  return STUDENT_HUB_BUNDLE.packs.find((p) => p.id === id);
}

export interface ExamResource {
  id: string;
  exam: 'sslc' | 'ii_puc';
  academicYear: string;
  session: BilingualText;
  subject: BilingualText;
  resourceType: 'official_portal' | 'model_paper' | 'past_paper' | 'blueprint' | 'timetable' | 'textbook';
  language: 'en' | 'kn' | 'bilingual';
  authority: BilingualText;
  title: BilingualText;
  url: string;
  verifiedOn: string;
  status: 'current' | 'archived';
  supersededNote?: BilingualText;
}

export const EXAM_RESOURCES: ExamResource[] = [
  {
    id: 'kseab-portal',
    exam: 'sslc',
    academicYear: '2026-27',
    session: { en: 'Annual & Supplementary', kn: 'ವಾರ್ಷಿಕ ಮತ್ತು ಪೂರಕ ಪರೀಕ್ಷೆಗಳು' },
    subject: { en: 'All SSLC Subjects', kn: 'ಎಲ್ಲಾ ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ವಿಷಯಗಳು' },
    resourceType: 'official_portal',
    language: 'bilingual',
    authority: { en: 'Karnataka School Examination and Assessment Board (KSEAB)', kn: 'ಕರ್ನಾಟಕ ಶಾಲಾ ಪರೀಕ್ಷೆ ಮತ್ತು ಮೌಲ್ಯನಿರ್ಣಯ ಮಂಡಳಿ (KSEAB)' },
    title: { en: 'KSEAB Official SSLC Portal — Circulars, Timetables & Blueprints', kn: 'KSEAB ಅಧಿಕೃತ ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ಪೋರ್ಟಲ್ — ಸುತ್ತೋಲೆಗಳು, ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ನೀಲನಕ್ಷೆ' },
    url: 'https://kseab.karnataka.gov.in/en',
    verifiedOn: '2026-12-11',
    status: 'current',
  },
  {
    id: 'kseab-sslc-model',
    exam: 'sslc',
    academicYear: '2026-27',
    session: { en: 'Annual Exam Preparation', kn: 'ವಾರ್ಷಿಕ ಪರೀಕ್ಷೆ ಸಿದ್ಧತೆ' },
    subject: { en: 'Mathematics, Science, Social & Languages', kn: 'ಗಣಿತ, ವಿಜ್ಞಾನ, ಸಮಾಜ ವಿಜ್ಞಾನ ಮತ್ತು ಭಾಷೆಗಳು' },
    resourceType: 'model_paper',
    language: 'bilingual',
    authority: { en: 'KSEAB Karnataka', kn: 'KSEAB ಕರ್ನಾಟಕ' },
    title: { en: 'KSEAB SSLC Model Question Papers & Blueprints (Official)', kn: 'KSEAB ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ಮಾದರಿ ಪ್ರಶ್ನೆಪತ್ರಿಕೆಗಳು ಮತ್ತು ನೀಲನಕ್ಷೆಗಳು (ಅಧಿಕೃತ)' },
    url: 'https://kseab.karnataka.gov.in/en',
    verifiedOn: '2026-12-11',
    status: 'current',
  },
  {
    id: 'ktbs-sslc-textbooks',
    exam: 'sslc',
    academicYear: '2026-27',
    session: { en: 'Academic Year 2026–27', kn: 'ಶೈಕ್ಷಣಿಕ ವರ್ಷ 2026–27' },
    subject: { en: 'Class 8–10 State Syllabus Textbooks', kn: '8–10ನೇ ತರಗತಿ ರಾಜ್ಯ ಪಠ್ಯಪುಸ್ತಕಗಳು' },
    resourceType: 'textbook',
    language: 'bilingual',
    authority: { en: 'Karnataka Textbook Society (KTBS)', kn: 'ಕರ್ನಾಟಕ ಪಠ್ಯಪುಸ್ತಕ ಸಂಘ (KTBS)' },
    title: { en: 'Official Karnataka State Textbooks (EN & KN PDFs)', kn: 'ಅಧಿಕೃತ ಕರ್ನಾಟಕ ರಾಜ್ಯ ಪಠ್ಯಪುಸ್ತಕಗಳು (ಇಂಗ್ಲಿಷ್ ಮತ್ತು ಕನ್ನಡ)' },
    url: 'https://ktbs.kar.nic.in/',
    verifiedOn: '2026-12-11',
    status: 'current',
  },
  {
    id: 'kseab-puc2-portal',
    exam: 'ii_puc',
    academicYear: '2026-27',
    session: { en: 'Exam 1, 2 & 3', kn: 'ಪರೀಕ್ಷೆ 1, 2 ಮತ್ತು 3' },
    subject: { en: 'PCMB, PCMC & EBCA', kn: 'PCMB, PCMC ಮತ್ತು EBCA' },
    resourceType: 'official_portal',
    language: 'bilingual',
    authority: { en: 'KSEAB / Department of Pre-University Education (DPUE)', kn: 'KSEAB / ಪದವಿ ಪೂರ್ವ ಶಿಕ್ಷಣ ಇಲಾಖೆ (DPUE)' },
    title: { en: 'KSEAB Official II PUC Portal — Circulars, Model Papers & Keys', kn: 'KSEAB ಅಧಿಕೃತ ದ್ವಿತೀಯ ಪಿಯುಸಿ ಪೋರ್ಟಲ್ — ಸುತ್ತೋಲೆ, ಮಾದರಿ ಪತ್ರಿಕೆ ಮತ್ತು ಉತ್ತರ ಕೀ' },
    url: 'https://kseab.karnataka.gov.in/en',
    verifiedOn: '2026-12-11',
    status: 'current',
  },
  {
    id: 'dpue-portal',
    exam: 'ii_puc',
    academicYear: '2026-27',
    session: { en: 'Academic Year 2026–27', kn: 'ಶೈಕ್ಷಣಿಕ ವರ್ಷ 2026–27' },
    subject: { en: 'All I & II PUC Subjects', kn: 'ಎಲ್ಲಾ ಪ್ರಥಮ ಮತ್ತು ದ್ವಿತೀಯ ಪಿಯುಸಿ ವಿಷಯಗಳು' },
    resourceType: 'blueprint',
    language: 'en',
    authority: { en: 'Department of Pre-University Education, Karnataka', kn: 'ಪದವಿ ಪೂರ್ವ ಶಿಕ್ಷಣ ಇಲಾಖೆ, ಕರ್ನಾಟಕ' },
    title: { en: 'DPUE Official Question Bank & Syllabus Portal', kn: 'DPUE ಅಧಿಕೃತ ಪ್ರಶ್ನೆ ಕೋಶ ಮತ್ತು ಪಠ್ಯಕ್ರಮ ಪೋರ್ಟಲ್' },
    url: 'https://pue.karnataka.gov.in/english',
    verifiedOn: '2026-12-11',
    status: 'current',
  },
  {
    id: 'kea-cet-portal',
    exam: 'ii_puc',
    academicYear: '2026-27',
    session: { en: 'KCET / UGCET Entrance', kn: 'KCET / UGCET ಪ್ರವೇಶ ಪರೀಕ್ಷೆ' },
    subject: { en: 'Physics, Chemistry, Mathematics & Biology', kn: 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ ಮತ್ತು ಜೀವಶಾಸ್ತ್ರ' },
    resourceType: 'timetable',
    language: 'bilingual',
    authority: { en: 'Karnataka Examinations Authority (KEA)', kn: 'ಕರ್ನಾಟಕ ಪರೀಕ್ಷಾ ಪ್ರಾಧಿಕಾರ (KEA)' },
    title: { en: 'KEA Official KCET Notifications & Information Bulletin', kn: 'KEA ಅಧಿಕೃತ KCET ಅಧಿಸೂಚನೆ ಮತ್ತು ಮಾಹಿತಿ ಕೈಪಿಡಿ' },
    url: 'https://cetonline.karnataka.gov.in/kea/',
    verifiedOn: '2026-12-11',
    status: 'current',
  },
  {
    id: 'kseab-sslc-2025-archive',
    exam: 'sslc',
    academicYear: '2024-25',
    session: { en: 'Archived Reference', kn: 'ಹಿಂದಿನ ವರ್ಷದ ಉಲ್ಲೇಖ' },
    subject: { en: 'SSLC Past Papers Archive', kn: 'ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ಹಿಂದಿನ ಪ್ರಶ್ನೆಪತ್ರಿಕೆಗಳು' },
    resourceType: 'past_paper',
    language: 'bilingual',
    authority: { en: 'KSEAB Karnataka', kn: 'KSEAB ಕರ್ನಾಟಕ' },
    title: { en: 'Previous Year SSLC Question Papers & Key Answers (Archive)', kn: 'ಹಿಂದಿನ ವರ್ಷದ ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ಪ್ರಶ್ನೆಪತ್ರಿಕೆಗಳು ಮತ್ತು ಉತ್ತರ ಕೀ (ಸಂಗ್ರಹ)' },
    url: 'https://kseab.karnataka.gov.in/en',
    verifiedOn: '2026-12-11',
    status: 'archived',
    supersededNote: {
      en: 'Archived for practice reference only. Always verify current 2026–27 blueprint and exam timetable on KSEAB.',
      kn: 'ಅಭ್ಯಾಸದ ಉಲ್ಲೇಖಕ್ಕೆ ಮಾತ್ರ. 2026–27ರ ಪ್ರಸ್ತುತ ನೀಲನಕ್ಷೆ ಮತ್ತು ವೇಳಾಪಟ್ಟಿಯನ್ನು KSEAB ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ.',
    },
  },
];

export interface PathwayRoute {
  id: string;
  stage: 'after_sslc' | 'after_puc';
  title: BilingualText;
  summary: BilingualText;
  subjectsOrFocus: BilingualText;
  typicalWork: BilingualText;
  costAndTravel: BilingualText;
  laterRoutes: BilingualText;
  verifyQuestion: BilingualText;
  officialUrl: string;
  officialLabel: BilingualText;
  verifiedOn: string;
}

export const PATHWAY_ROUTES: PathwayRoute[] = [
  {
    id: 'puc-pcmb',
    stage: 'after_sslc',
    title: { en: 'II PUC Science — PCMB', kn: 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMB' },
    summary: { en: 'Physics, Chemistry, Mathematics & Biology (offered at Jnanavahini PU College, Koppa).', kn: 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ ಮತ್ತು ಜೀವಶಾಸ್ತ್ರ (ಜ್ಞಾನವಾಹಿನಿ ಪಿಯು ಕಾಲೇಜು, ಕೊಪ್ಪದಲ್ಲಿ ಲಭ್ಯ).' },
    subjectsOrFocus: { en: 'Heavy concept + lab + numerical workload across both Maths and Biology.', kn: 'ಗಣಿತ ಮತ್ತು ಜೀವಶಾಸ್ತ್ರ ಎರಡರಲ್ಲೂ ಆಳವಾದ ಪರಿಕಲ್ಪನೆ, ಪ್ರಯೋಗಾಲಯ ಮತ್ತು ಲೆಕ್ಕಾಚಾರ.' },
    typicalWork: { en: 'Medicine, Nursing, Pharmacy, Agriculture, Biotechnology, Engineering, or Pure Science.', kn: 'ವೈದ್ಯಕೀಯ, ನರ್ಸಿಂಗ್, ಫಾರ್ಮಸಿ, ಕೃಷಿ ವಿಜ್ಞಾನ, ಜೈವಿಕ ತಂತ್ರಜ್ಞಾನ, ಇಂಜಿನಿಯರಿಂಗ್ ಅಥವಾ ಮೂಲ ವಿಜ್ಞಾನ.' },
    costAndTravel: { en: 'Available locally in Koppa (plus girls’ hostel & >95% SSLC merit concession).', kn: 'ಕೊಪ್ಪದಲ್ಲಿಯೇ ಲಭ್ಯ (ಬಾಲಕಿಯರ ಹಾಸ್ಟೆಲ್ ಮತ್ತು 95%+ ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ಮೆರಿಟ್ ರಿಯಾಯಿತಿ).' },
    laterRoutes: { en: 'NEET, KCET, B.Sc., B.Pharm, B.Sc. Agriculture, B.E./B.Tech.', kn: 'NEET, KCET, B.Sc., B.Pharm, B.Sc. ಕೃಷಿ, B.E./B.Tech.' },
    verifyQuestion: { en: 'Can I comfortably manage both Maths and Biology revision daily for two years?', kn: 'ಎರಡು ವರ್ಷಗಳ ಕಾಲ ಗಣಿತ ಮತ್ತು ಜೀವಶಾಸ್ತ್ರ ಎರಡನ್ನೂ ಪ್ರತಿದಿನ ನಿಭಾಯಿಸಲು ನನಗೆ ಸಾಧ್ಯವೇ?' },
    officialUrl: 'https://pue.karnataka.gov.in/english',
    officialLabel: { en: 'DPUE Karnataka', kn: 'DPUE ಕರ್ನಾಟಕ' },
    verifiedOn: '2026-12-11',
  },
  {
    id: 'puc-pcmc',
    stage: 'after_sslc',
    title: { en: 'II PUC Science — PCMC', kn: 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMC' },
    summary: { en: 'Physics, Chemistry, Mathematics & Computer Science (offered at Jnanavahini PU College, Koppa).', kn: 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ ಮತ್ತು ಗಣಕ ವಿಜ್ಞಾನ (ಜ್ಞಾನವಾಹಿನಿ ಪಿಯು ಕಾಲೇಜು, ಕೊಪ್ಪದಲ್ಲಿ ಲಭ್ಯ).' },
    subjectsOrFocus: { en: 'Strong maths, programming logic, problem-solving, and lab practicals.', kn: 'ಬಲವಾದ ಗಣಿತ, ಪ್ರೋಗ್ರಾಮಿಂಗ್ ತರ್ಕ, ಸಮಸ್ಯೆ ಪರಿಹಾರ ಮತ್ತು ಲ್ಯಾಬ್ ಪ್ರಾಯೋಗಿಕ.' },
    typicalWork: { en: 'Software development, Engineering, Data Science, Electronics, Architecture, or Defence.', kn: 'ಸಾಫ್ಟ್‌ವೇರ್, ಇಂಜಿನಿಯರಿಂಗ್, ಡೇಟಾ ಸೈನ್ಸ್, ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್, ಆರ್ಕಿಟೆಕ್ಚರ್ ಅಥವಾ ರಕ್ಷಣಾ ಸೇವೆ.' },
    costAndTravel: { en: 'Available locally in Koppa with integrated KCET/JEE orientation.', kn: 'ಕೊಪ್ಪದಲ್ಲಿಯೇ KCET/JEE ಮಾರ್ಗದರ್ಶನದೊಂದಿಗೆ ಲಭ್ಯ.' },
    laterRoutes: { en: 'KCET, JEE, B.E./B.Tech, BCA, B.Sc. Computer Science, NDA.', kn: 'KCET, JEE, B.E./B.Tech, BCA, B.Sc. ಕಂಪ್ಯೂಟರ್ ಸೈನ್ಸ್, NDA.' },
    verifyQuestion: { en: 'Am I sure I do not need Biology for medical/allied health courses?', kn: 'ವೈದ್ಯಕೀಯ/ಆರೋಗ್ಯ ಕ್ಷೇತ್ರಕ್ಕೆ ಜೀವಶಾಸ್ತ್ರ ಬೇಕಿಲ್ಲ ಎಂಬುದು ನನಗೆ ಖಚಿತವೇ?' },
    officialUrl: 'https://pue.karnataka.gov.in/english',
    officialLabel: { en: 'DPUE Karnataka', kn: 'DPUE ಕರ್ನಾಟಕ' },
    verifiedOn: '2026-12-11',
  },
  {
    id: 'puc-ebca',
    stage: 'after_sslc',
    title: { en: 'II PUC Commerce — EBCA', kn: 'ಪಿಯುಸಿ ವಾಣಿಜ್ಯ — EBCA' },
    summary: { en: 'Economics, Business Studies, Computer Science & Accountancy (offered at Jnanavahini PU College, Koppa).', kn: 'ಅರ್ಥಶಾಸ್ತ್ರ, ವ್ಯವಹಾರ ಅಧ್ಯಯನ, ಗಣಕ ವಿಜ್ಞಾನ ಮತ್ತು ಲೆಕ್ಕಶಾಸ್ತ್ರ (ಜ್ಞಾನವಾಹಿನಿ ಪಿಯು ಕಾಲೇಜು, ಕೊಪ್ಪದಲ್ಲಿ ಲಭ್ಯ).' },
    subjectsOrFocus: { en: 'Accounting logic, financial statements, business management, and computer applications.', kn: 'ಲೆಕ್ಕಪತ್ರ ತರ್ಕ, ಹಣಕಾಸು ವರದಿ, ವ್ಯವಹಾರ ನಿರ್ವಹಣೆ ಮತ್ತು ಕಂಪ್ಯೂಟರ್ ಅನ್ವಯಿಕೆ.' },
    typicalWork: { en: 'Chartered Accountancy, Banking, Finance, Business Management, Tax, or Tech-enabled Commerce.', kn: 'ಚಾರ್ಟರ್ಡ್ ಅಕೌಂಟೆನ್ಸಿ (CA), ಬ್ಯಾಂಕಿಂಗ್, ಹಣಕಾಸು, ವ್ಯವಹಾರ ನಿರ್ವಹಣೆ ಅಥವಾ ತೆರಿಗೆ ಕ್ಷೇತ್ರ.' },
    costAndTravel: { en: 'Available locally in Koppa with lower lab/coaching overhead than Science.', kn: 'ಕೊಪ್ಪದಲ್ಲಿಯೇ ಕಡಿಮೆ ವೆಚ್ಚದಲ್ಲಿ ಲಭ್ಯ.' },
    laterRoutes: { en: 'B.Com, BBA, BCA, CA Foundation, CS, CMA, Law (5-yr LLB).', kn: 'B.Com, BBA, BCA, CA ಫೌಂಡೇಶನ್, CS, CMA, ಕಾನೂನು (5 ವರ್ಷದ LLB).' },
    verifyQuestion: { en: 'Do I enjoy structured numerical problem solving and understanding how businesses work?', kn: 'ವ್ಯವಸ್ಥಿತ ಲೆಕ್ಕಾಚಾರ ಮತ್ತು ವ್ಯವಹಾರದ ಕಾರ್ಯವಿಧಾನವನ್ನು ಅರಿಯುವುದು ನನಗೆ ಇಷ್ಟವೇ?' },
    officialUrl: 'https://pue.karnataka.gov.in/english',
    officialLabel: { en: 'DPUE Karnataka', kn: 'DPUE ಕರ್ನಾಟಕ' },
    verifiedOn: '2026-12-11',
  },
  {
    id: 'diploma-polytechnic',
    stage: 'after_sslc',
    title: { en: '3-Year Diploma (Polytechnic) / ITI', kn: '3 ವರ್ಷದ ಡಿಪ್ಲೊಮಾ (ಪಾಲಿಟೆಕ್ನಿಕ್) / ITI' },
    summary: { en: 'Hands-on technical training directly after SSLC with faster job readiness or lateral entry to Engineering.', kn: 'ಎಸ್‌ಎಸ್‌ಎಲ್‌ಸಿ ನಂತರ ನೇರ ಪ್ರಾಯೋಗಿಕ ತಾಂತ್ರಿಕ ತರಬೇತಿ — ಬೇಗ ಉದ್ಯೋಗ ಅಥವಾ ಇಂಜಿನಿಯರಿಂಗ್ ಲ್ಯಾಟರಲ್ ಎಂಟ್ರಿ.' },
    subjectsOrFocus: { en: 'Workshop practicals, Civil/Mechanical/Electrical/CS trades, and applied engineering.', kn: 'ವರ್ಕ್‌ಶಾಪ್ ಪ್ರಾಯೋಗಿಕ, ಸಿವಿಲ್/ಮೆಕ್ಯಾನಿಕಲ್/ಎಲೆಕ್ಟ್ರಿಕಲ್/CS ಮತ್ತು ಅನ್ವಯಿಕ ತಂತ್ರಜ್ಞಾನ.' },
    typicalWork: { en: 'Junior Engineer, Technician, Electrical/Electronics maintenance, Plant operations, or Self-employment.', kn: 'ಜೂನಿಯರ್ ಇಂಜಿನಿಯರ್, ತಂತ್ರಜ್ಞ, ವಿದ್ಯುತ್/ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್ ನಿರ್ವಹಣೆ ಅಥವಾ ಸ್ವಯಂ ಉದ್ಯೋಗ.' },
    costAndTravel: { en: 'Government polytechnics have low fees; verify nearest campus & hostel/bus commute from Koppa.', kn: 'ಸರ್ಕಾರಿ ಪಾಲಿಟೆಕ್ನಿಕ್ ಶುಲ್ಕ ಕಡಿಮೆ; ಕೊಪ್ಪದಿಂದ ಹತ್ತಿರದ ಕಾಲೇಜು ಮತ್ತು ಪ್ರಯಾಣ/ಹಾಸ್ಟೆಲ್ ಪರಿಶೀಲಿಸಿ.' },
    laterRoutes: { en: 'Direct employment, DCET lateral entry into 2nd-year B.E., or Apprenticeship.', kn: 'ನೇರ ಉದ್ಯೋಗ, DCET ಮೂಲಕ 2ನೇ ವರ್ಷದ B.E. ಪ್ರವೇಶ ಅಥವಾ ಅಪ್ರೆಂಟಿಸ್‌ಶಿಪ್.' },
    verifyQuestion: { en: 'Do I prefer hands-on workshop learning over two more years of theoretical board exams?', kn: 'ಇನ್ನೆರಡು ವರ್ಷದ ಥಿಯರಿ ಪರೀಕ್ಷೆಗಿಂತ ಪ್ರಾಯೋಗಿಕ ತಾಂತ್ರಿಕ ಕಲಿಕೆ ನನಗೆ ಹೆಚ್ಚು ಸೂಕ್ತವೇ?' },
    officialUrl: 'https://dtek.karnataka.gov.in/english',
    officialLabel: { en: 'DTE Karnataka', kn: 'DTE ಕರ್ನಾಟಕ' },
    verifiedOn: '2026-12-11',
  },
  {
    id: 'puc-eng-cet',
    stage: 'after_puc',
    title: { en: 'B.E. / B.Tech via KCET / JEE', kn: 'B.E. / B.Tech (KCET / JEE ಮೂಲಕ)' },
    summary: { en: '4-year engineering degree in CS, Electronics, Civil, Mechanical, AI, or Agricultural Engineering.', kn: 'CS, ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್, ಸಿವಿಲ್, ಮೆಕ್ಯಾನಿಕಲ್, AI ಅಥವಾ ಕೃಷಿ ಇಂಜಿನಿಯರಿಂಗ್‌ನಲ್ಲಿ 4 ವರ್ಷದ ಪದವಿ.' },
    subjectsOrFocus: { en: 'Requires PCM in II PUC; KCET ranks combine II PUC PCM marks and CET exam score (check current KEA bulletin).', kn: 'ದ್ವಿತೀಯ ಪಿಯುಸಿಯಲ್ಲಿ PCM ಅಗತ್ಯ; KCET ರ್ಯಾಂಕ್ ನಿಯಮಗಳನ್ನು ಪ್ರಸ್ತುತ KEA ಕೈಪಿಡಿಯಲ್ಲಿ ಪರಿಶೀಲಿಸಿ.' },
    typicalWork: { en: 'Software, Core Engineering, Infrastructure, R&D, Public Sector (PSU/GATE).', kn: 'ಸಾಫ್ಟ್‌ವೇರ್, ಕೋರ್ ಇಂಜಿನಿಯರಿಂಗ್, ಮೂಲಸೌಕರ್ಯ, ಸಂಶೋಧನೆ ಮತ್ತು ಸರ್ಕಾರಿ ಉದ್ಯಮಗಳು.' },
    costAndTravel: { en: 'Government/aided CET seats have regulated fees; factor in hostel costs in Bengaluru/Mangaluru/Shivamogga.', kn: 'ಸರ್ಕಾರಿ/ಅನುದಾನಿತ CET ಸೀಟುಗಳಿಗೆ ನಿಯಂತ್ರಿತ ಶುಲ್ಕ; ಬೆಂಗಳೂರು/ಮಂಗಳೂರು/ಶಿವಮೊಗ್ಗ ಹಾಸ್ಟೆಲ್ ವೆಚ್ಚ ಪರಿಗಣಿಸಿ.' },
    laterRoutes: { en: 'Campus placement, M.Tech (GATE), MBA, Civil Services (UPSC/KPSC).', kn: 'ಕ್ಯಾಂಪಸ್ ಉದ್ಯೋಗ, M.Tech (GATE), MBA, ನಾಗರಿಕ ಸೇವೆಗಳು (UPSC/KPSC).' },
    verifyQuestion: { en: 'Have I checked the latest KEA KCET application dates and category-wise fee structure?', kn: 'ಇತ್ತೀಚಿನ KEA KCET ಅರ್ಜಿ ದಿನಾಂಕ ಮತ್ತು ವರ್ಗವಾರು ಶುಲ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿದ್ದೇನೆಯೇ?' },
    officialUrl: 'https://cetonline.karnataka.gov.in/kea/',
    officialLabel: { en: 'KEA Karnataka', kn: 'KEA ಕರ್ನಾಟಕ' },
    verifiedOn: '2026-12-11',
  },
  {
    id: 'puc-health-agri',
    stage: 'after_puc',
    title: { en: 'Medical, Allied Health & Agriculture', kn: 'ವೈದ್ಯಕೀಯ, ಅಲೈಡ್ ಹೆಲ್ತ್ ಮತ್ತು ಕೃಷಿ ವಿಜ್ಞಾನ' },
    summary: { en: 'MBBS, BDS, BAMS, B.Sc. Nursing, B.Pharm, Physiotherapy, or B.Sc. Agriculture / Forestry.', kn: 'MBBS, BDS, BAMS, B.Sc. ನರ್ಸಿಂಗ್, B.Pharm, ಫಿಸಿಯೋಥೆರಪಿ ಅಥವಾ B.Sc. ಕೃಷಿ / ಅರಣ್ಯಶಾಸ್ತ್ರ.' },
    subjectsOrFocus: { en: 'Requires PCB in II PUC; NEET-UG for Medical/Dental/AYUSH, KCET for Agriculture/Veterinary/Pharmacy.', kn: 'ದ್ವಿತೀಯ ಪಿಯುಸಿಯಲ್ಲಿ PCB ಅಗತ್ಯ; ವೈದ್ಯಕೀಯಕ್ಕೆ NEET-UG, ಕೃಷಿ/ಪಶುವೈದ್ಯಕೀಯ/ಫಾರ್ಮಸಿಗೆ KCET.' },
    typicalWork: { en: 'Clinical care, Hospitals, Horticulture/Coffee/Areca research (highly relevant in Malnad), Pharma.', kn: 'ವೈದ್ಯಕೀಯ ಸೇವೆ, ಆಸ್ಪತ್ರೆ, ತೋಟಗಾರಿಕೆ/ಕೃಷಿ ಸಂಶೋಧನೆ (ಮಲೆನಾಡಿಗೆ ಅತ್ಯಂತ ಸೂಕ್ತ), ಫಾರ್ಮಾ.' },
    costAndTravel: { en: 'Verify government vs private seat fees and study duration (4–5.5 years) before committing.', kn: 'ಸರ್ಕಾರಿ ಮತ್ತು ಖಾಸಗಿ ಸೀಟುಗಳ ಶುಲ್ಕ ಹಾಗೂ ಅಧ್ಯಯನದ ಅವಧಿಯನ್ನು (4–5.5 ವರ್ಷ) ಮುಂಚಿತವಾಗಿ ಪರಿಶೀಲಿಸಿ.' },
    laterRoutes: { en: 'PG specialization, Clinical practice, State Agri/Forestry services, Research.', kn: 'ಸ್ನಾತಕೋತ್ತರ ಪದವಿ, ಕ್ಲಿನಿಕಲ್ ಸೇವೆ, ರಾಜ್ಯ ಕೃಷಿ/ಅರಣ್ಯ ಇಲಾಖೆ ಸೇವೆಗಳು.' },
    verifyQuestion: { en: 'Which allied health or Malnad agriculture routes match my realistic rank and family budget?', kn: 'ನನ್ನ ನಿರೀಕ್ಷಿತ ರ್ಯಾಂಕ್ ಮತ್ತು ಕುಟುಂಬದ ಬಜೆಟ್‌ಗೆ ಯಾವ ಆರೋಗ್ಯ ಅಥವಾ ಕೃಷಿ ಕೋರ್ಸ್ ಸೂಕ್ತ?' },
    officialUrl: 'https://cetonline.karnataka.gov.in/kea/',
    officialLabel: { en: 'KEA & NTA Portals', kn: 'KEA ಮತ್ತು NTA ಪೋರ್ಟಲ್' },
    verifiedOn: '2026-12-11',
  },
  {
    id: 'puc-commerce-prof',
    stage: 'after_puc',
    title: { en: 'B.Com / BBA / CA / Banking & Law', kn: 'B.Com / BBA / CA / ಬ್ಯಾಂಕಿಂಗ್ ಮತ್ತು ಕಾನೂನು' },
    summary: { en: 'Degree + professional credentials in Accounting, Finance, Management, Computer Applications (BCA), or Law.', kn: 'ಲೆಕ್ಕಶಾಸ್ತ್ರ, ಹಣಕಾಸು, ನಿರ್ವಹಣೆ, BCA ಅಥವಾ ಕಾನೂನಿನಲ್ಲಿ ಪದವಿ ಮತ್ತು ವೃತ್ತಿಪರ ಅರ್ಹತೆ.' },
    subjectsOrFocus: { en: 'Open to EBCA (and Science) students; combine a 3-year degree with CA/CMA/CS or banking exams.', kn: 'EBCA (ಮತ್ತು ವಿಜ್ಞಾನ) ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಮುಕ್ತ; 3 ವರ್ಷದ ಪದವಿಯೊಂದಿಗೆ CA/CMA/CS ಅಥವಾ ಬ್ಯಾಂಕಿಂಗ್ ಪರೀಕ್ಷೆ.' },
    typicalWork: { en: 'Audit & Tax, Banking (IBPS/SBI), Corporate Finance, Accounting, Business Ownership, Legal Practice.', kn: 'ಆಡಿಟ್ ಮತ್ತು ತೆರಿಗೆ, ಬ್ಯಾಂಕಿಂಗ್ (IBPS/SBI), ಕಾರ್ಪೊರೇಟ್ ಹಣಕಾಸು, ಸ್ವಂತ ಉದ್ಯಮ ಅಥವಾ ವಕೀಲಿಕೆ.' },
    costAndTravel: { en: 'Strong degree colleges exist in Koppa/Chikkamagaluru/Shivamogga at very affordable fees.', kn: 'ಕೊಪ್ಪ/ಚಿಕ್ಕಮಗಳೂರು/ಶಿವಮೊಗ್ಗದಲ್ಲಿಯೇ ಕಡಿಮೆ ಶುಲ್ಕದಲ್ಲಿ ಉತ್ತಮ ಪದವಿ ಕಾಲೇಜುಗಳು ಲಭ್ಯ.' },
    laterRoutes: { en: 'CA / CMA / CS, MBA, M.Com, Bank PO, UPSC/KPSC, LLB.', kn: 'CA / CMA / CS, MBA, M.Com, ಬ್ಯಾಂಕ್ PO, UPSC/KPSC, LLB.' },
    verifyQuestion: { en: 'Which single skill (Tally/Excel, CA Foundation, or Banking aptitude) can I pair with my degree?', kn: 'ಪದವಿಯ ಜೊತೆಗೆ ಯಾವ ಒಂದು ವೃತ್ತಿಪರ ಕೌಶಲ್ಯವನ್ನು (Tally/Excel, CA ಅಥವಾ ಬ್ಯಾಂಕಿಂಗ್) ಕಲಿಯಬಹುದು?' },
    officialUrl: 'https://www.icai.org/',
    officialLabel: { en: 'ICAI Official Portal', kn: 'ICAI ಅಧಿಕೃತ ಪೋರ್ಟಲ್' },
    verifiedOn: '2026-12-11',
  },
];

export const EXAM_CHECKLISTS = {
  eve: {
    title: { en: 'Exam-Eve Checklist (Night Before)', kn: 'ಪರೀಕ್ಷೆಯ ಹಿಂದಿನ ರಾತ್ರಿಯ ಪರಿಶೀಲನಾ ಪಟ್ಟಿ' },
    items: [
      { en: 'Verify the official exam timetable & reporting time from your school notice / hall ticket.', kn: 'ಶಾಲೆಯ ಸೂಚನೆ / ಪ್ರವೇಶ ಪತ್ರದಿಂದ ಅಧಿಕೃತ ಪರೀಕ್ಷಾ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ವರದಿ ಸಮಯವನ್ನು ಪರಿಶೀಲಿಸಿ.' },
      { en: 'Pack hall ticket, school ID card, 2 blue/black ballpoint pens, pencil, eraser, scale & geometry box.', kn: 'ಪ್ರವೇಶ ಪತ್ರ, ಶಾಲಾ ಗುರುತಿನ ಚೀಟಿ, 2 ನೀಲಿ/ಕಪ್ಪು ಪೆನ್, ಪೆನ್ಸಿಲ್, ರಬ್ಬರ್, ಸ್ಕೇಲ್ ಮತ್ತು ಜಾಮಿತಿ ಪೆಟ್ಟಿಗೆ ಇರಿಸಿ.' },
      { en: 'Review only your 1-page formula / key-point sheet — avoid learning brand-new chapters late at night.', kn: 'ನಿಮ್ಮ 1 ಪುಟದ ಸೂತ್ರ / ಪ್ರಮುಖ ಅಂಶಗಳ ಹಾಳೆಯನ್ನು ಮಾತ್ರ ಪುನರಾವರ್ತಿಸಿ — ರಾತ್ರಿ ಹೊಸ ಅಧ್ಯಾಯ ಓದಬೇಡಿ.' },
      { en: 'Plan morning transport from your village/town with a 20-minute buffer for Koppa traffic or rain.', kn: 'ಬೆಳಗಿನ ಪ್ರಯಾಣವನ್ನು 20 ನಿಮಿಷಗಳ ಹೆಚ್ಚುವರಿ ಸಮಯದೊಂದಿಗೆ ಯೋಜಿಸಿ.' },
      { en: 'Sleep at least 7–8 hours so memory recall stays sharp during the exam.', kn: 'ಪರೀಕ್ಷೆಯಲ್ಲಿ ನೆನಪಿನ ಶಕ್ತಿ ಚುರುಕಾಗಿರಲು ಕನಿಷ್ಠ 7–8 ಗಂಟೆ ನಿದ್ರೆ ಮಾಡಿ.' },
    ],
  },
  day: {
    title: { en: 'Exam-Day & Paper Strategy Checklist', kn: 'ಪರೀಕ್ಷಾ ದಿನದ ಮತ್ತು ಪ್ರಶ್ನೆಪತ್ರಿಕೆ ತಂತ್ರದ ಪಟ್ಟಿ' },
    items: [
      { en: 'Eat a light, familiar breakfast and carry a transparent water bottle.', kn: 'ಲಘು ಉಪಾಹಾರ ಸೇವಿಸಿ ಮತ್ತು ಪಾರದರ್ಶಕ ನೀರಿನ ಬಾಟಲಿ ತೆಗೆದುಕೊಳ್ಳಿ.' },
      { en: 'Use the 15-minute reading time to mark sure-shot questions and spot internal choices.', kn: '15 ನಿಮಿಷಗಳ ಓದುವ ಸಮಯದಲ್ಲಿ ಖಚಿತ ಉತ್ತರ ಗೊತ್ತಿರುವ ಪ್ರಶ್ನೆಗಳನ್ನು ಮತ್ತು ಆಯ್ಕೆಗಳನ್ನು ಗುರುತಿಸಿ.' },
      { en: 'Write question numbers clearly in the margin and show intermediate steps for Maths/Accountancy.', kn: 'ಮಾರ್ಜಿನ್‌ನಲ್ಲಿ ಪ್ರಶ್ನೆ ಸಂಖ್ಯೆಯನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಬರೆದು, ಗಣಿತ/ಲೆಕ್ಕಶಾಸ್ತ್ರದಲ್ಲಿ ಹಂತಗಳನ್ನು ತೋರಿಸಿ.' },
      { en: 'If stuck on a question for >3 minutes, leave space, mark it, and return at the end.', kn: 'ಒಂದು ಪ್ರಶ್ನೆಯಲ್ಲಿ 3 ನಿಮಿಷಕ್ಕಿಂತ ಹೆಚ್ಚು ಸಿಲುಕಿದರೆ ಜಾಗ ಬಿಟ್ಟು ಮುಂದುವರಿಯಿರಿ, ಕೊನೆಯಲ್ಲಿ ಬನ್ನಿ.' },
      { en: 'Keep the final 10 minutes to check units (Ω, ₹, cm), signs (−/+), and unanswered sub-parts.', kn: 'ಕೊನೆಯ 10 ನಿಮಿಷಗಳಲ್ಲಿ ಏಕಮಾನಗಳು (Ω, ₹, cm), ಚಿಹ್ನೆಗಳು (−/+) ಮತ್ತು ಬಿಟ್ಟುಹೋದ ಉಪ-ಪ್ರಶ್ನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.' },
    ],
  },
};
