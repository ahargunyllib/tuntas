import { Link } from "@tanstack/react-router";

export const TicketLink = ({ ticketNumber }: { ticketNumber: string }) => (
  <Link
    className="text-mono text-primary font-mono underline-offset-4 hover:underline"
    params={{ number: ticketNumber }}
    to="/tickets/$number"
  >
    {ticketNumber}
  </Link>
);
