interface FieldLabelProps {
  htmlFor: string;
  label: string;
  required?: boolean;
}

// Older forms put (*) inside the label, sometimes before a length hint.
export function FieldLabel({ htmlFor, label, required }: FieldLabelProps) {
  const text = label.replace(/\s*(?:\(\*\)|\*)(?=\s|$)/, '');
  return (
    <label htmlFor={htmlFor} className="text-[13px] font-medium leading-snug text-foreground">
      {text}
      {(required || text !== label) && (
        <span aria-hidden="true" title="Bắt buộc" className="ml-1 font-bold text-destructive">*</span>
      )}
    </label>
  );
}
