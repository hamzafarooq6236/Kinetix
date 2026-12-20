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

export interface EmailChangeAlertProps {
  displayName: string;
  previousEmail: string;
  requestedNewEmail: string;
  recoverUrl: string;
}

export function EmailChangeAlertTemplate({
  displayName,
  previousEmail,
  requestedNewEmail,
  recoverUrl,
}: EmailChangeAlertProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>
        Security alert: an email address change was requested on your Kinetix
        account
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.headerBand}>
            <Text style={styles.brandWordmark}>KINETIX</Text>
            <Text style={styles.brandSubtitle}>Account Security Notice</Text>
          </Section>

          <Section style={styles.cardBody}>
            <Heading as="h1" style={styles.heading}>
              Email address change requested
            </Heading>
            <Text style={styles.paragraph}>Hello {displayName},</Text>
            <Text style={styles.paragraph}>
              A request was submitted to change the email address on your
              Kinetix account from <strong>{previousEmail}</strong> to{" "}
              <strong>{requestedNewEmail}</strong>.
            </Text>

            <Text style={styles.alertNote}>
              Your account email will not change until the new address is
              confirmed. If you did not authorize this request, reset your
              passphrase immediately — doing so cancels any pending email change
              and signs out all active sessions.
            </Text>

            <Section style={styles.ctaWrap}>
              <Button href={recoverUrl} style={styles.button}>
                Secure account &amp; reset passphrase
              </Button>
            </Section>
          </Section>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              If you initiated this change yourself, no action is needed on this
              address — simply complete confirmation from {requestedNewEmail}.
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
  alertNote: {
    backgroundColor: "#FEF6E7",
    border: "1px solid #F1D399",
    borderRadius: "8px",
    color: "#9A5B13",
    fontSize: "13px",
    lineHeight: "20px",
    margin: "20px 0",
    padding: "12px 14px",
  },
  ctaWrap: {
    margin: "24px 0 4px",
  },
  button: {
    backgroundColor: "#1B1547",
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
