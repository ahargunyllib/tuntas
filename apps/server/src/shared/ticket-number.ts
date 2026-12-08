export const formatTicketNumber = (ticketNumber: number) =>
  `TCK-${ticketNumber}`;

const MAX_TICKET_NUMBER = 2_147_483_647;

export const parseTicketNumber = (ticketNumber: string) => {
  const number = Number(ticketNumber.slice("TCK-".length));

  return Number.isSafeInteger(number) && number <= MAX_TICKET_NUMBER
    ? number
    : null;
};
