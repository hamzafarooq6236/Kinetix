import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export type ScreeningDecisionEmailOutcome = "Clear" | "KeepHeld";

export interface ScreeningDecisionEmailProps {
  displayName: string;
  projectTitle: string;
  prdVersionNumber: number;
  decision: ScreeningDecisionEmailOutcome;
  reason: string;
  actionUrl: string;
}

export function ScreeningDecisionTemplate({
  displayName,
  projectTitle,
  prdVersionNumber,
  decision,
  reason,
  actionUrl,
}: ScreeningDecisionEmailProps) {
  const isCleared = decision === "Clear";
  const badgeStyle = isCleared ? styles.badgeOk : styles.badgeFail;
  const badgeLabel = isCleared ? "CLEARED & PUBLISHED" : "KEPT HELD";
  const headingText = isCleared
    ? `PRD v${prdVersionNumber} cleared and published`
    : `PRD v${prdVersionNumber} remains held`;

  return (
    <Html lang="en">
      <Head />
      <Preview>
        {headingText} — {projectTitle}
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>
              ScopeScribe Publication Governance
            </Text>
          </Section>

          <Section style={styles.cardBody}>
            <Text style={badgeStyle}>{badgeLabel}</Text>
            <Heading as="h1" style={styles.heading}>
              {headingText}
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              {isCleared ? (
                <>
                  An administrator has reviewed held version{" "}
                  <strong>v{prdVersionNumber}</strong> of your project{" "}
                  <strong>{projectTitle}</strong> and cleared it for publication.
                  Your PRD is now published.
                </>
              ) : (
                <>
                  An administrator has reviewed held version{" "}
                  <strong>v{prdVersionNumber}</strong> of your project{" "}
                  <strong>{projectTitle}</strong> and decided to keep it held.
                  Version v{prdVersionNumber} remains immutable; you can edit
                  your draft and fork <strong>v{prdVersionNumber + 1}</strong> in
                  ScopeScribe Studio to resolve the flagged items.
                </>
              )}
            </Text>

            <Section style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Recorded review reason</Text>
              <Text style={styles.reasonBody}>{reason}</Text>
            </Section>

            <Section style={styles.ctaWrap}>
              <Button href={actionUrl} style={styles.button}>
                {isCleared
                  ? "View published PRD"
                  : `Open Studio to fork v${prdVersionNumber + 1}`}
              </Button>
            </Section>

            <Hr style={styles.divider} />

            <Text style={styles.fallbackLabel}>
              If the button does not open, visit your ScopeScribe Studio
              directly:
            </Text>
            <Text style={styles.fallbackLink}>
              <Link href={actionUrl} style={styles.link}>
                {actionUrl}
              </Link>
            </Text>
          </Section>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              This screening review decision was recorded in Kinetix&apos;s
              append-only audit trail. Held PRD versions are never mutated.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: {
    backgroundColor: "#F7F7FA",
    color: "#181728",
    fontFamily:
      "'Albert Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    margin: "0",
    padding: "32px 16px",
  },
  container: {
    backgroundColor: "#FFFFFF",
    border: "1px solid #E6E7EE",
    borderRadius: "12px",
    margin: "0 auto",
    maxWidth: "560px",
    overflow: "hidden" as const,
  },
  headerBand: {
    backgroundColor: "#1B1547",
    padding: "24px 32px",
  },
  brandWordmark: {
    color: "#FFFFFF",
    fontSize: "14px",
    fontWeight: 500,
    letterSpacing: "0.18em",
    margin: "0",
  },
  brandSubtitle: {
    color: "#C9C4EE",
    fontSize: "12px",
    fontWeight: 400,
    margin: "6px 0 0",
  },
  cardBody: {
    padding: "32px",
  },
  badgeOk: {
    backgroundColor: "#E9F6EF",
    borderRadius: "999px",
    color: "#1B6B4B",
    display: "inline-block",
    fontSize: "11px",
    fontWeight: 500,
    letterSpacing: "0.08em",
    margin: "0 0 12px",
    padding: "4px 10px",
  },
  badgeFail: {
    backgroundColor: "#FDECEF",
    borderRadius: "999px",
    color: "#A62639",
    display: "inline-block",
    fontSize: "11px",
    fontWeight: 500,
    letterSpacing: "0.08em",
    margin: "0 0 12px",
    padding: "4px 10px",
  },
  heading: {
    color: "#1B1547",
    fontSize: "24px",
    fontWeight: 500,
    letterSpacing: "-0.02em",
    lineHeight: "30px",
    margin: "0 0 16px",
  },
  paragraph: {
    color: "#181728",
    fontSize: "15px",
    fontWeight: 400,
    lineHeight: "24px",
    margin: "0 0 14px",
  },
  reasonBox: {
    backgroundColor: "#F7F7FA",
    border: "1px solid #E6E7EE",
    borderRadius: "8px",
    margin: "18px 0",
    padding: "14px 16px",
  },
  reasonLabel: {
    color: "#5A5C72",
    fontSize: "11px",
    fontWeight: 500,
    letterSpacing: "0.06em",
    margin: "0 0 4px",
    textTransform: "uppercase" as const,
  },
  reasonBody: {
    color: "#181728",
    fontSize: "14px",
    lineHeight: "22px",
    margin: "0",
  },
  ctaWrap: {
    margin: "24px 0",
  },
  button: {
    backgroundColor: "#6B5CE7",
    borderRadius: "8px",
    color: "#FFFFFF",
    display: "inline-block",
    fontSize: "14px",
    fontWeight: 500,
    padding: "12px 24px",
    textDecoration: "none",
  },
  divider: {
    borderColor: "#E6E7EE",
    margin: "20px 0",
  },
  fallbackLabel: {
    color: "#5A5C72",
    fontSize: "12px",
    lineHeight: "18px",
    margin: "0 0 6px",
  },
  fallbackLink: {
    fontSize: "12px",
    lineHeight: "18px",
    margin: "0",
    wordBreak: "break-all" as const,
  },
  link: {
    color: "#6B5CE7",
    textDecoration: "underline",
  },
  footer: {
    backgroundColor: "#F7F7FA",
    borderTop: "1px solid #E6E7EE",
    padding: "16px 32px",
  },
  footerText: {
    color: "#5A5C72",
    fontSize: "12px",
    lineHeight: "18px",
    margin: "0",
  },
} as const;
