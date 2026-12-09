export type CustomerRatingOutcome = "rated" | "already_rated" | "not_rateable";

export const HIGHEST_CUSTOMER_RATING = 5;

export const customerRatingReply = (
  outcome: CustomerRatingOutcome,
  score: number
) => {
  switch (outcome) {
    case "rated": {
      return `Terima kasih! Nilai Anda: ${score} dari ${HIGHEST_CUSTOMER_RATING}.`;
    }

    case "already_rated": {
      return "Nilai Anda untuk percakapan ini sudah kami catat. Terima kasih!";
    }

    case "not_rateable": {
      return "Maaf, nilai ini tidak bisa kami catat.";
    }

    default: {
      return outcome satisfies never;
    }
  }
};
