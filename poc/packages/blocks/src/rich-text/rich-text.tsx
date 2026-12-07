import styles from './rich-text.module.css';

export interface RichTextProps {
  heading?: string;
  body: string;
}

export function RichText({ heading, body }: RichTextProps) {
  const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <section className={styles.text}>
      {heading && <h2 className={styles.heading}>{heading}</h2>}
      {paragraphs.map((p, i) => (
        <p key={i} className={styles.paragraph}>
          {p}
        </p>
      ))}
    </section>
  );
}
