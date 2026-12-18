interface FieldLabelProps {
  htmlFor: string;
  label: string;
  required?: boolean;
}

// Older forms put (*) inside the label, sometimes before a length hint.
export function FieldLabel({ htmlFor, label, required }: FieldLabelProps) {
  const text = label.replace(/\s*(?:\(\*\)|\*)(?=\s|$)/, '');
  return (
    <label
      htmlFor={htmlFor}
      className={`text-[13px] font-medium leading-snug text-foreground ${
        required || text !== label
          ? "after:ml-1 after:font-bold after:text-destructive after:content-['*']"
          : ''
      }`}
    >
      {text}
    </label>
  );
}
