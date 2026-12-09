import { ONBOARDING_QUESTIONS } from "@tuntas/db";

import { normalizeText } from "./extract.ts";

export const ONBOARDING_TITLE = "Business basics";

const HEADINGS = {
  openingHours: "Opening hours",
  contact: "Contact",
  returnsAndCancellations: "Returns and cancellations",
  delivery: "Delivery",
  payment: "Payment",
} as const satisfies Record<(typeof ONBOARDING_QUESTIONS)[number], string>;

export type OnboardingForm = Partial<
  Record<(typeof ONBOARDING_QUESTIONS)[number], string | undefined>
>;

export const onboardingDocument = (answers: OnboardingForm) => {
  const answered = ONBOARDING_QUESTIONS.flatMap((question) => {
    const answer = normalizeText(answers[question] ?? "");

    return answer.length > 0 ? [{ question, answer }] : [];
  });

  return {
    title: ONBOARDING_TITLE,
    body: answered
      .map(({ question, answer }) => `## ${HEADINGS[question]}\n\n${answer}`)
      .join("\n\n"),
    onboardingAnswers: Object.fromEntries(
      answered.map(({ question, answer }) => [question, answer])
    ),
  };
};
