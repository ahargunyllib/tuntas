import type { McpTool } from "@tuntas/contracts";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Switch } from "@/shared/components/ui/switch";

import { riskLevels } from "../utils/risk-levels";

export interface McpToolRules {
  riskLevel: McpTool["riskLevel"];
  requiresVerifiedIdentity: boolean;
}

const NOT_SET = "not_set";

const riskOptions = [
  { value: NOT_SET, label: "Not set" },
  ...riskLevels.map(({ value, title }) => ({ value, label: title })),
];

export const McpToolRiskSelect = ({
  tool,
  disabled,
  onChange,
}: {
  tool: McpTool;
  disabled: boolean;
  onChange: (rules: McpToolRules) => void;
}) => (
  <Select
    disabled={disabled || tool.inputSchema === null}
    items={riskOptions}
    onValueChange={(value) => {
      const level = riskLevels.find((candidate) => candidate.value === value);

      onChange({
        riskLevel: level?.value ?? null,
        requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
      });
    }}
    value={tool.riskLevel ?? NOT_SET}
  >
    <SelectTrigger
      aria-label={`Risk level of ${tool.name}`}
      className="w-40"
      size="sm"
    >
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {riskOptions.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

export const McpToolIdentitySwitch = ({
  tool,
  disabled,
  onChange,
}: {
  tool: McpTool;
  disabled: boolean;
  onChange: (rules: McpToolRules) => void;
}) => (
  <Switch
    aria-label={`${tool.name} needs a verified Customer identity`}
    checked={tool.requiresVerifiedIdentity}
    disabled={disabled || tool.inputSchema === null}
    onCheckedChange={(checked) => {
      onChange({
        riskLevel: tool.riskLevel,
        requiresVerifiedIdentity: checked,
      });
    }}
  />
);
