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

export interface ResetPasswordEmailProps {
  displayName: string;
  resetUrl: string;
  expiresMinutes?: number;
}

export function ResetPasswordTemplate({
  displayName,
  resetUrl,
  expiresMinutes = 30,
}: ResetPasswordEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>
        Reset your Kinetix passphrase — single-use link valid for{" "}
        {String(expiresMinutes)} minutes
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>
              Account Security &amp; Access Recovery
            </Text>
          </Section>

          <Section style={styles.cardBody}>
            <Heading as="h1" style={styles.heading}>
              Reset your passphrase
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              We received a request to reset the passphrase on your Kinetix
              account. Use the button below to choose a new 15–128 character
              passphrase.
            </Text>

            <Section style={styles.ctaWrap}>
              <Button href={resetUrl} style={styles.button}>
                Choose a new passphrase
              </Button>
            </Section>

            <Text style={styles.metaNote}>
              This recovery link is single-use and expires in {expiresMinutes}{" "}
              minutes. Completing a passphrase reset signs out all active
              sessions and cancels any pending email address changes.
            </Text>

            <Hr style={styles.divider} />

            <Text style={styles.fallbackLabel}>
              If the button does not open, copy and paste this link into your
              browser:
            </Text>
            <Text style={styles.fallbackLink}>
              <Link href={resetUrl} style={styles.link}>
                {resetUrl}
              </Link>
            </Text>
          </Section>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              If you did not request a passphrase reset, you can safely ignore
              this email. Your existing passphrase and active sessions will not
              change unless this link is used.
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
  metaNote: {
    backgroundColor: "#EFEDFD",
    borderRadius: "8px",
    color: "#1B1547",
    fontSize: "13px",
    lineHeight: "20px",
    margin: "0 0 20px",
    padding: "12px 14px",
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
