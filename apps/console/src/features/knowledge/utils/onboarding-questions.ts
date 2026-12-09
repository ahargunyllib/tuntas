import type { OnboardingAnswers } from "@tuntas/contracts";

export const ONBOARDING_ANSWER_MAX_LENGTH = 2000;

export const ONBOARDING_QUESTIONS = [
  {
    name: "openingHours",
    label: "When are you open?",
    description: "Days and hours, and when customers can expect a reply.",
    placeholder:
      "Monday to Friday, 09:00 to 17:00 WIB. Closed on public holidays.",
  },
  {
    name: "contact",
    label: "How can customers reach you?",
    description: "Phone, email, address, or anything else besides this chat.",
    placeholder: "Email hello@example.com or call 021 555 0100.",
  },
  {
    name: "returnsAndCancellations",
    label: "What is your return or cancellation policy?",
    description: "Time limits, conditions, and how refunds are paid.",
    placeholder:
      "Unused items can be returned within 14 days. Refunds take 5 working days.",
  },
  {
    name: "delivery",
    label: "How do you deliver?",
    description:
      "Couriers, areas, delivery times, and costs. Skip it if you don't deliver.",
    placeholder:
      "JNE and SiCepat across Indonesia, 1 to 3 working days in Java.",
  },
  {
    name: "payment",
    label: "How can customers pay?",
    description: "Payment methods and deadlines.",
    placeholder:
      "Bank transfer, QRIS, and credit cards. Unpaid orders are cancelled after 24 hours.",
  },
] as const satisfies {
  name: keyof OnboardingAnswers;
  label: string;
  description: string;
  placeholder: string;
}[];
