import { useForm } from "@tanstack/react-form";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";

export const escalationTimeouts = [
  { label: "15 minutes", value: "15" },
  { label: "1 hour", value: "60" },
  { label: "4 hours", value: "240" },
  { label: "Next business day", value: "next-day" },
] as const;

export const tools = [
  "get_order_status",
  "resend_invoice",
  "cancel_order",
  "issue_refund",
  "change_plan",
] as const;

export const riskLevels = [
  {
    value: "read",
    title: "Read",
    description: "Looks up the customer's own data. The AI uses it alone.",
  },
  {
    value: "low",
    title: "Low-risk write",
    description: "Reversible, allowed by policy. The AI uses it alone.",
  },
  {
    value: "consequential",
    title: "Consequential",
    description: "Refunds, cancellations. An operator approves first.",
  },
] as const;

export const urgencyTriggers = [
  { value: "chargeback", label: "Customer mentions a chargeback" },
  { value: "large-order", label: "Order is over $500" },
  { value: "no-answer", label: "Third message without an answer" },
] as const;

const businessConfigSchema = z.object({
  businessName: z.string().trim().min(1, "Enter the business name."),
  website: z.union([
    z.literal(""),
    z.url({ message: "Enter a full address, like https://shop.com." }),
  ]),
  supportEmail: z.email("Enter a full email address, like help@shop.com."),
  escalationTimeout: z.enum(["15", "60", "240", "next-day"]),
  effectiveFrom: z
    .date()
    .nullable()
    .refine((date) => date !== null, "Pick the date this policy starts."),
  refundPolicy: z
    .string()
    .trim()
    .min(20, "Describe the policy in at least 20 characters."),
  tool: z
    .enum(tools)
    .nullable()
    .refine((tool) => tool !== null, "Pick a tool from the list."),
  riskLevel: z.enum(["read", "low", "consequential"]),
  urgencyTriggers: z.array(z.enum(["chargeback", "large-order", "no-answer"])),
  askCustomerFirst: z.boolean(),
});

type BusinessConfig = z.input<typeof businessConfigSchema>;

const defaultValues: BusinessConfig = {
  businessName: "Kopi Nusantara",
  website: "",
  supportEmail: "",
  escalationTimeout: "60",
  effectiveFrom: null,
  refundPolicy: "Refunds within 14 days of delivery, unopened items only.",
  tool: null,
  riskLevel: "consequential",
  urgencyTriggers: ["chargeback"],
  askCustomerFirst: true,
};

export const useBusinessConfigForm = () =>
  useForm({
    defaultValues,
    validators: { onChange: businessConfigSchema },
    onSubmit: ({ value }) => {
      toast.add({
        type: "success",
        title: "Configuration saved",
        description: `${value.businessName} now escalates after ${
          escalationTimeouts.find(
            (timeout) => timeout.value === value.escalationTimeout
          )?.label ?? value.escalationTimeout
        }.`,
      });
    },
  });
