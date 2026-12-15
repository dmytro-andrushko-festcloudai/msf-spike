import { SECTION_TYPES, type PageNode, type SectionType } from '@msf/block-schema';
import { contactSection } from './contact-section';
import { ctaSection } from './cta-section';
import { featuresSection } from './features-section';
import { heroSection } from './hero-section';
import { regenerateIds } from './regenerate-ids';
import { splitSection } from './split-section';
import { textSection } from './text-section';

export { SECTION_TYPES, type SectionType };
export { regenerateIds, stripIds } from './regenerate-ids';

const BUILDERS: Record<SectionType, () => PageNode> = {
  HeroSection: heroSection,
  FeaturesSection: featuresSection,
  SplitSection: splitSection,
  CtaSection: ctaSection,
  TextSection: textSection,
  ContactSection: contactSection,
};

/** A fresh copy of the section's default tree; every call issues new ids. */
export function sectionTree(type: SectionType): PageNode[] {
  return regenerateIds([BUILDERS[type]()]);
}
