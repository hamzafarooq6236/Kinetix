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

export type VerificationDecisionOutcome = "Approved" | "Rejected" | "Revoked";

export interface VerificationDecisionEmailProps {
  displayName: string;
  subjectKind: "identity" | "evidence";
  itemLabel: string;
  decision: VerificationDecisionOutcome;
  reason: string;
  bonusCreditsGranted?: number;
  actionUrl: string;
}

export function VerificationDecisionTemplate({
  displayName,
  subjectKind,
  itemLabel,
  decision,
  reason,
  bonusCreditsGranted = 0,
  actionUrl,
}: VerificationDecisionEmailProps) {
  const kindLabel =
    subjectKind === "identity"
      ? "Synthetic identity declaration"
      : "Competence evidence";

  const isApproved = decision === "Approved";
  const badgeStyle = isApproved ? styles.badgeOk : styles.badgeFail;

  return (
    <Html lang="en">
      <Head />
      <Preview>
        {kindLabel} {decision.toLowerCase()} — {itemLabel}
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>
              Verification &amp; Trust Governance
            </Text>
          </Section>

          <Section style={styles.cardBody}>
            <Text style={badgeStyle}>{decision.toUpperCase()}</Text>
            <Heading as="h1" style={styles.heading}>
              {kindLabel} {decision.toLowerCase()}
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              An administrator has reviewed your{" "}
              {subjectKind === "identity"
                ? "synthetic identity declaration"
                : "competence evidence submission"}{" "}
              (<strong>{itemLabel}</strong>) and recorded the outcome{" "}
              <strong>{decision}</strong>.
            </Text>

            <Section style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Recorded review reason</Text>
              <Text style={styles.reasonBody}>{reason}</Text>
            </Section>

            {bonusCreditsGranted > 0 ? (
              <Section style={styles.bonusBox}>
                <Text style={styles.bonusText}>
                  {`+${bonusCreditsGranted} Earn-to-Bid credits have been added to your ledger for holding an active, identity-verified Freelancer profile.`}
                </Text>
              </Section>
            ) : null}

            <Section style={styles.ctaWrap}>
              <Button href={actionUrl} style={styles.button}>
                View verification status
              </Button>
            </Section>

            <Hr style={styles.divider} />

            <Text style={styles.fallbackLabel}>
              If the button does not open, visit your verification history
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
              This review decision was logged in Kinetix&apos;s append-only
              audit trail. Synthetic MOCK-* references are used strictly for
              academic identity simulation.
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
  bonusBox: {
    backgroundColor: "#EFEDFD",
    borderRadius: "8px",
    margin: "0 0 18px",
    padding: "12px 14px",
  },
  bonusText: {
    color: "#1B1547",
    fontSize: "13px",
    fontWeight: 500,
    lineHeight: "20px",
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
