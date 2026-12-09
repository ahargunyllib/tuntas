const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
});

const oneDecimal = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

const NOTHING_YET = "—";

export const formatShare = (share: number | null) =>
  share === null ? NOTHING_YET : percent.format(share);

export const formatScore = (score: number | null) =>
  score === null ? NOTHING_YET : `${oneDecimal.format(score)} / 5`;

export const formatMinutes = (minutes: number | null) => {
  if (minutes === null) {
    return NOTHING_YET;
  }

  if (minutes < 1) {
    return "under 1 min";
  }

  if (minutes < 60) {
    return `${Math.round(minutes)} min`;
  }

  return `${oneDecimal.format(minutes / 60)} h`;
};

export const formatCount = (count: number) => count.toLocaleString("en-US");
