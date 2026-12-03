export default function FormField({ label, multiline, ...props }) {
  const Input = multiline ? 'textarea' : 'input';
  return <label className="field"><span>{label}</span><Input {...props} /></label>;
}
