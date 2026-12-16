export interface SelectChoice {
  value: string;
  label: string;
}

/** One choice per value, in the order given: a stored duplicate is drawn once. */
export function uniqueChoices(choices: SelectChoice[]): SelectChoice[] {
  const seen = new Set<string>();
  return choices.filter((choice) => !seen.has(choice.value) && seen.add(choice.value));
}
