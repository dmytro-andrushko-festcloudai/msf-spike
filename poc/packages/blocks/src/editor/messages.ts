const GENERIC = 'This value is not valid. Check it and try again.';

// What the schema libraries say by default, and the words a non-technical person has no use for.
const TECHNICAL =
  /expected .* received|^Invalid (input|option|key|value|type)|^Unrecognized key|^Too (small|big)|\b(zod|regex|path|schema|invalid_type|href|slug|undefined|null|json)\b/i;

export interface Issue {
  path: string;
  message: string;
}

/** Whether a message was written for a person, as opposed to an error text of a library or the network. */
export const isHumanMessage = (message: string): boolean => message.trim() !== '' && !TECHNICAL.test(message);

/** A message from the schema or the page rules, as the panel shows it next to a field. */
export function humanMessage(issue: Issue): string {
  const message = issue.message.trim();
  if (message === '' || TECHNICAL.test(message)) return GENERIC;
  return message.charAt(0).toUpperCase() + message.slice(1);
}
