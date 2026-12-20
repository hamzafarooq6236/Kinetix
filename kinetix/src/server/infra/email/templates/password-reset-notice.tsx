import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export interface PasswordResetNoticeProps {
  displayName: string;
  signInUrl: string;
}

export function PasswordResetNoticeTemplate({
  displayName,
  signInUrl,
}: PasswordResetNoticeProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>
        Your Kinetix passphrase was updated and all active sessions were signed
        out
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>Account Security Notice</Text>
          </Section>

          <Section style={styles.cardBody}>
            <Heading as="h1" style={styles.heading}>
              Your passphrase was reset
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              Your Kinetix account passphrase was successfully updated. For your
              protection, all previously active sessions were signed out and any
              pending email address change requests were cancelled.
            </Text>

            <Section style={styles.ctaWrap}>
              <Button href={signInUrl} style={styles.button}>
                Sign in with your new passphrase
              </Button>
            </Section>
          </Section>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              If you did not perform this reset, initiate recovery immediately
              and contact Kinetix support.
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
  ctaWrap: {
    margin: "24px 0 4px",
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
