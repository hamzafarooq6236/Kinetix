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

export interface ProjectInvitationEmailProps {
  displayName: string;
  projectTitle: string;
  /** "Priority" = automatic top-5 invitation from a MatchRun; "Manual" = the Client invited directly. */
  kind: "Priority" | "Manual";
  creditExempt: boolean;
  rank: number | null;
  actionUrl: string;
}

export function ProjectInvitationTemplate({
  displayName,
  projectTitle,
  kind,
  creditExempt,
  rank,
  actionUrl,
}: ProjectInvitationEmailProps) {
  const heading =
    kind === "Priority"
      ? `Priority invitation: ${projectTitle}`
      : `You were invited to ${projectTitle}`;

  return (
    <Html lang="en">
      <Head />
      <Preview>{heading}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>Talent matching</Text>
          </Section>

          <Section style={styles.cardBody}>
            <Text style={styles.badge}>
              {kind === "Priority" ? "PRIORITY INVITATION" : "CLIENT INVITATION"}
            </Text>
            <Heading as="h1" style={styles.heading}>
              {heading}
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              {kind === "Priority" ? (
                <>
                  Your profile ranked {rank ? <strong>#{rank}</strong> : "in the top five"} for the
                  published project <strong>{projectTitle}</strong> under the transparent Kinetix
                  matching formula (50% Relevance, 15% Verification, 15% Reputation, 10%
                  Availability, 10% Budget fit).
                </>
              ) : (
                <>
                  The Client behind <strong>{projectTitle}</strong> reviewed your match and invited
                  you to look at the published PRD.
                </>
              )}
            </Text>
            <Text style={styles.paragraph}>
              {creditExempt
                ? "This invitation is credit-exempt. "
                : ""}
              Open the project to read the full PRD and your score breakdown, then acknowledge or
              decline the invitation. Proposals and contracts unlock in Increment 2; no contract is
              awarded automatically.
            </Text>

            <Section style={styles.ctaWrap}>
              <Button href={actionUrl} style={styles.button}>
                Review the invitation
              </Button>
            </Section>

            <Hr style={styles.divider} />
            <Text style={styles.fallbackLabel}>If the button does not open, visit:</Text>
            <Text style={styles.fallbackLink}>
              <Link href={actionUrl} style={styles.link}>
                {actionUrl}
              </Link>
            </Text>
          </Section>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              You received this because your Freelancer profile is active and available for
              matching. Set your availability to Unavailable to stop receiving invitations.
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
    fontFamily: "'Albert Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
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
  headerBand: { backgroundColor: "#1B1547", padding: "24px 32px" },
  brandWordmark: {
    color: "#FFFFFF",
    fontSize: "14px",
    fontWeight: 500,
    letterSpacing: "0.18em",
    margin: "0",
  },
  brandSubtitle: { color: "#C9C4EE", fontSize: "12px", fontWeight: 400, margin: "6px 0 0" },
  cardBody: { padding: "32px" },
  badge: {
    backgroundColor: "#EFEDFD",
    borderRadius: "999px",
    color: "#3F33A6",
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
  ctaWrap: { margin: "24px 0 8px" },
  button: {
    backgroundColor: "#5B4FD6",
    borderRadius: "8px",
    color: "#FFFFFF",
    display: "inline-block",
    fontSize: "15px",
    fontWeight: 500,
    padding: "12px 20px",
    textDecoration: "none",
  },
  divider: { borderColor: "#E6E7EE", margin: "24px 0 16px" },
  fallbackLabel: { color: "#5C5F77", fontSize: "13px", margin: "0 0 4px" },
  fallbackLink: { fontSize: "13px", margin: "0", wordBreak: "break-all" as const },
  link: { color: "#5B4FD6" },
  footer: { backgroundColor: "#F7F7FA", padding: "16px 32px" },
  footerText: { color: "#5C5F77", fontSize: "12px", lineHeight: "18px", margin: "0" },
};
