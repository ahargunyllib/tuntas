import type { AnyFieldApi } from "@tanstack/react-form";
import { format } from "date-fns";
import { CalendarIcon, GlobeIcon } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { Calendar } from "@/shared/components/ui/calendar";
import { Card, CardContent, CardFooter } from "@/shared/components/ui/card";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/shared/components/ui/combobox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/shared/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/shared/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Switch } from "@/shared/components/ui/switch";
import { Textarea } from "@/shared/components/ui/textarea";

import {
  escalationTimeouts,
  riskLevels,
  tools,
  urgencyTriggers,
  useBusinessConfigForm,
} from "../hooks/use-business-config-form";
import { ShowcaseSection } from "./showcase-section";

const formId = "business-config-form";

const isFieldInvalid = (field: AnyFieldApi) =>
  !field.state.meta.isValid &&
  (field.state.meta.isBlurred || field.form.state.submissionAttempts > 0);

const toMessage = (error: unknown): { message?: string } => {
  if (typeof error === "string") {
    return { message: error };
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return { message: error.message };
  }
  return {};
};

const FieldErrors = ({ field }: { field: AnyFieldApi }) => {
  if (!isFieldInvalid(field)) {
    return null;
  }
  const errors: unknown[] = field.state.meta.errors;
  return <FieldError errors={errors.map(toMessage)} />;
};

export const FormShowcase = () => {
  const form = useBusinessConfigForm();

  return (
    <ShowcaseSection
      description="Business configuration with TanStack Form and a Zod schema. Leave a field or save to see the checks."
      title="Forms"
    >
      <Card className="max-w-2xl">
        <CardContent>
          <form
            id={formId}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            <FieldGroup>
              <form.Field name="businessName">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>Business name</FieldLabel>
                    <Input
                      aria-invalid={isFieldInvalid(field)}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        field.handleChange(event.target.value);
                      }}
                      value={field.state.value}
                    />
                    <FieldErrors field={field} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="website">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>Website</FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <GlobeIcon />
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-invalid={isFieldInvalid(field)}
                        id={field.name}
                        name={field.name}
                        onBlur={field.handleBlur}
                        onChange={(event) => {
                          field.handleChange(event.target.value);
                        }}
                        placeholder="https://shop.com"
                        type="url"
                        value={field.state.value}
                      />
                    </InputGroup>
                    <FieldDescription>
                      Optional. The AI reads public pages here during
                      onboarding.
                    </FieldDescription>
                    <FieldErrors field={field} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="supportEmail">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>Support email</FieldLabel>
                    <Input
                      aria-invalid={isFieldInvalid(field)}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        field.handleChange(event.target.value);
                      }}
                      placeholder="help@shop.com"
                      type="email"
                      value={field.state.value}
                    />
                    <FieldErrors field={field} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="escalationTimeout">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>
                      Escalation timeout
                    </FieldLabel>
                    <Select
                      items={escalationTimeouts}
                      name={field.name}
                      onValueChange={(value) => {
                        if (value !== null) {
                          field.handleChange(value);
                        }
                      }}
                      value={field.state.value}
                    >
                      <SelectTrigger
                        className="w-56"
                        id={field.name}
                        onBlur={field.handleBlur}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {escalationTimeouts.map((timeout) => (
                          <SelectItem key={timeout.value} value={timeout.value}>
                            {timeout.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      How long a ticket waits for an operator before it is
                      flagged.
                    </FieldDescription>
                  </Field>
                )}
              </form.Field>

              <form.Field name="effectiveFrom">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>
                      Policy effective from
                    </FieldLabel>
                    <Popover
                      onOpenChange={(open) => {
                        if (!open) {
                          field.handleBlur();
                        }
                      }}
                    >
                      <PopoverTrigger
                        render={
                          <Button
                            aria-invalid={isFieldInvalid(field)}
                            className="data-[empty=true]:text-muted-foreground w-56 justify-start font-normal"
                            data-empty={field.state.value === null}
                            id={field.name}
                            variant="outline"
                          />
                        }
                      >
                        <CalendarIcon data-icon="inline-start" />
                        {field.state.value === null
                          ? "Pick a date"
                          : format(field.state.value, "PPP")}
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0">
                        <Calendar
                          mode="single"
                          onSelect={(date) => {
                            field.handleChange(date ?? null);
                          }}
                          selected={field.state.value ?? undefined}
                        />
                      </PopoverContent>
                    </Popover>
                    <FieldErrors field={field} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="refundPolicy">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>Refund policy</FieldLabel>
                    <Textarea
                      aria-invalid={isFieldInvalid(field)}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        field.handleChange(event.target.value);
                      }}
                      value={field.state.value}
                    />
                    <FieldErrors field={field} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="tool">
                {(field) => (
                  <Field data-invalid={isFieldInvalid(field)}>
                    <FieldLabel htmlFor={field.name}>Tool</FieldLabel>
                    <Combobox
                      items={tools}
                      onValueChange={(value) => {
                        field.handleChange(value);
                      }}
                      value={field.state.value}
                    >
                      <ComboboxInput
                        aria-invalid={isFieldInvalid(field)}
                        className="w-72 font-mono"
                        id={field.name}
                        onBlur={field.handleBlur}
                        placeholder="Search tools"
                      />
                      <ComboboxContent>
                        <ComboboxEmpty>No tools match.</ComboboxEmpty>
                        <ComboboxList>
                          {(tool: string) => (
                            <ComboboxItem
                              className="font-mono"
                              key={tool}
                              value={tool}
                            >
                              {tool}
                            </ComboboxItem>
                          )}
                        </ComboboxList>
                      </ComboboxContent>
                    </Combobox>
                    <FieldErrors field={field} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="riskLevel">
                {(field) => (
                  <FieldSet>
                    <FieldLegend variant="label">Risk level</FieldLegend>
                    <RadioGroup
                      name={field.name}
                      onValueChange={(value) => {
                        const level = riskLevels.find(
                          (candidate) => candidate.value === value
                        );
                        if (level) {
                          field.handleChange(level.value);
                        }
                      }}
                      value={field.state.value}
                    >
                      {riskLevels.map((level) => (
                        <FieldLabel
                          htmlFor={`risk-${level.value}`}
                          key={level.value}
                        >
                          <Field orientation="horizontal">
                            <FieldContent>
                              <FieldTitle>{level.title}</FieldTitle>
                              <FieldDescription>
                                {level.description}
                              </FieldDescription>
                            </FieldContent>
                            <RadioGroupItem
                              id={`risk-${level.value}`}
                              value={level.value}
                            />
                          </Field>
                        </FieldLabel>
                      ))}
                    </RadioGroup>
                  </FieldSet>
                )}
              </form.Field>

              <form.Field mode="array" name="urgencyTriggers">
                {(field) => (
                  <FieldSet>
                    <FieldLegend variant="label">
                      Mark as urgent when
                    </FieldLegend>
                    <FieldGroup className="gap-3">
                      {urgencyTriggers.map((trigger) => (
                        <Field key={trigger.value} orientation="horizontal">
                          <Checkbox
                            checked={field.state.value.includes(trigger.value)}
                            id={`urgent-${trigger.value}`}
                            name={field.name}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                field.pushValue(trigger.value);
                                return;
                              }
                              const index = field.state.value.indexOf(
                                trigger.value
                              );
                              if (index !== -1) {
                                field.removeValue(index);
                              }
                            }}
                          />
                          <FieldLabel
                            className="font-normal"
                            htmlFor={`urgent-${trigger.value}`}
                          >
                            {trigger.label}
                          </FieldLabel>
                        </Field>
                      ))}
                    </FieldGroup>
                  </FieldSet>
                )}
              </form.Field>

              <form.Field name="askCustomerFirst">
                {(field) => (
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel htmlFor={field.name}>
                        Ask the customer before escalating
                      </FieldLabel>
                      <FieldDescription>
                        The AI asks one clarifying question when it lacks
                        information.
                      </FieldDescription>
                    </FieldContent>
                    <Switch
                      checked={field.state.value}
                      id={field.name}
                      name={field.name}
                      onCheckedChange={field.handleChange}
                    />
                  </Field>
                )}
              </form.Field>
            </FieldGroup>
          </form>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button
            onClick={() => {
              form.reset();
            }}
            type="button"
            variant="ghost"
          >
            Discard changes
          </Button>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button disabled={isSubmitting} form={formId} type="submit">
                Save configuration
              </Button>
            )}
          </form.Subscribe>
        </CardFooter>
      </Card>
    </ShowcaseSection>
  );
};
