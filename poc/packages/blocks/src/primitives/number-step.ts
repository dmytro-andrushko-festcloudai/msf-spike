/** Moves a number field by one of its steps and tells the page, so listeners see a typed change; the browser keeps it within min and max. */
export function stepNumber(input: HTMLInputElement, direction: 1 | -1): void {
  if (direction === 1) input.stepUp();
  else input.stepDown();
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
