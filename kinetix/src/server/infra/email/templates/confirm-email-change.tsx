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

export interface ConfirmEmailChangeProps {
  displayName: string;
  newEmail: string;
  confirmUrl: string;
  expiresHours?: number;
}

export function ConfirmEmailChangeTemplate({
  displayName,
  newEmail,
  confirmUrl,
  expiresHours = 24,
}: ConfirmEmailChangeProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>
        Confirm your new Kinetix email address ({newEmail}) — link valid for{" "}
        {String(expiresHours)} hours
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>
              Account Security &amp; Email Confirmation
            </Text>
          </Section>

          <Section style={styles.cardBody}>
            <Heading as="h1" style={styles.heading}>
              Confirm your new email address
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              You requested to update the email address on your Kinetix account
              to <strong>{newEmail}</strong>. Confirm below to complete the
              change without affecting your profile, verification status, or
              project history.
            </Text>

            <Section style={styles.ctaWrap}>
              <Button href={confirmUrl} style={styles.button}>
                Confirm new email address
              </Button>
            </Section>

            <Text style={styles.metaNote}>
              This confirmation link is single-use and expires in {expiresHours}{" "}
              hours. Requesting another change or resetting your passphrase
              automatically cancels this link.
            </Text>

            <Hr style={styles.divider} />

            <Text style={styles.fallbackLabel}>
              If the button does not open, copy and paste this link into your
              browser:
            </Text>
            <Text style={styles.fallbackLink}>
              <Link href={confirmUrl} style={styles.link}>
                {confirmUrl}
              </Link>
            </Text>
          </Section>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              If you did not request this email address update on Kinetix, you
              can safely ignore this message.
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
