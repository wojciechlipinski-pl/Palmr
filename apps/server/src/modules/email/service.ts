import nodemailer from "nodemailer";

import { ConfigService } from "../config/service";
import { renderTemplate } from "./template";

// Polish plural: 1 -> one, 2-4 (except 12-14) -> few, otherwise many.
const plPlural = (n: number, one: string, few: string, many: string) =>
  n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

interface SmtpConfig {
  smtpEnabled: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpSecure?: string;
  smtpNoAuth?: string;
  smtpTrustSelfSigned?: string;
}

export class EmailService {
  private configService = new ConfigService();

  private async createTransporter() {
    const smtpEnabled = await this.configService.getValue("smtpEnabled");
    if (smtpEnabled !== "true") {
      return null;
    }

    const port = Number(await this.configService.getValue("smtpPort"));
    const smtpSecure = (await this.configService.getValue("smtpSecure")) || "auto";
    const smtpNoAuth = await this.configService.getValue("smtpNoAuth");
    const smtpTrustSelfSigned = await this.configService.getValue("smtpTrustSelfSigned");

    let secure = false;
    let requireTLS = false;

    if (smtpSecure === "ssl") {
      secure = true;
    } else if (smtpSecure === "tls") {
      requireTLS = true;
    } else if (smtpSecure === "none") {
      secure = false;
      requireTLS = false;
    } else if (smtpSecure === "auto") {
      if (port === 465) {
        secure = true;
      } else if (port === 587 || port === 25) {
        requireTLS = true;
      }
    }

    const transportConfig: any = {
      host: await this.configService.getValue("smtpHost"),
      port: port,
      secure: secure,
      requireTLS: requireTLS,
    };

    if (smtpSecure !== "none") {
      transportConfig.tls = {
        rejectUnauthorized: smtpTrustSelfSigned === "true" ? false : true,
      };
    }

    if (smtpNoAuth !== "true") {
      transportConfig.auth = {
        user: await this.configService.getValue("smtpUser"),
        pass: await this.configService.getValue("smtpPass"),
      };
    }

    return nodemailer.createTransport(transportConfig);
  }

  async testConnection(config?: SmtpConfig) {
    let smtpConfig: SmtpConfig;

    if (config) {
      smtpConfig = config;
    } else {
      smtpConfig = {
        smtpEnabled: await this.configService.getValue("smtpEnabled"),
        smtpHost: await this.configService.getValue("smtpHost"),
        smtpPort: await this.configService.getValue("smtpPort"),
        smtpUser: await this.configService.getValue("smtpUser"),
        smtpPass: await this.configService.getValue("smtpPass"),
        smtpSecure: (await this.configService.getValue("smtpSecure")) || "auto",
        smtpNoAuth: await this.configService.getValue("smtpNoAuth"),
        smtpTrustSelfSigned: await this.configService.getValue("smtpTrustSelfSigned"),
      };
    }

    if (smtpConfig.smtpEnabled !== "true") {
      throw new Error("SMTP is not enabled");
    }

    const port = Number(smtpConfig.smtpPort);
    const smtpSecure = smtpConfig.smtpSecure || "auto";
    const smtpNoAuth = smtpConfig.smtpNoAuth;

    let secure = false;
    let requireTLS = false;

    if (smtpSecure === "ssl") {
      secure = true;
    } else if (smtpSecure === "tls") {
      requireTLS = true;
    } else if (smtpSecure === "none") {
      secure = false;
      requireTLS = false;
    } else if (smtpSecure === "auto") {
      if (port === 465) {
        secure = true;
      } else if (port === 587 || port === 25) {
        requireTLS = true;
      }
    }

    const transportConfig: any = {
      host: smtpConfig.smtpHost,
      port: port,
      secure: secure,
      requireTLS: requireTLS,
    };

    if (smtpSecure !== "none") {
      transportConfig.tls = {
        rejectUnauthorized: smtpConfig.smtpTrustSelfSigned === "true" ? false : true,
      };
    }

    if (smtpNoAuth !== "true") {
      transportConfig.auth = {
        user: smtpConfig.smtpUser,
        pass: smtpConfig.smtpPass,
      };
    }

    const transporter = nodemailer.createTransport(transportConfig);

    try {
      await transporter.verify();
      return { success: true, message: "SMTP connection successful" };
    } catch (error: any) {
      throw new Error(`SMTP connection failed: ${error.message}`);
    }
  }

  async sendPasswordResetEmail(to: string, resetToken: string, origin: string) {
    const transporter = await this.createTransporter();
    if (!transporter) {
      throw new Error("SMTP is not enabled");
    }

    const fromName = await this.configService.getValue("smtpFromName");
    const fromEmail = await this.configService.getValue("smtpFromEmail");
    const appName = await this.configService.getValue("appName");

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: `${appName} - Prośba o reset hasła`,
      html: `
        <h1>${appName} - Prośba o reset hasła</h1>
        <p>Kliknij poniższy link, aby zresetować hasło:</p>
        <a href="${origin}/reset-password?token=${resetToken}">
          Zresetuj hasło
        </a>
        <p>Link wygaśnie za 1 godzinę.</p>
      `,
    });
  }

  private defaultShareNotificationSubject(appName: string, shareTitle: string) {
    return `${appName} - ${shareTitle} - udostępniono Ci pliki`;
  }

  private defaultShareNotificationHtml(appName: string, sender: string, shareTitle: string, shareLink: string) {
    return `
        <!DOCTYPE html>
        <html lang="pl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${appName} - Udostępnione pliki</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5; color: #333333;">
          <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); overflow: hidden; margin-top: 40px; margin-bottom: 40px;">
            <!-- Header -->
            <div style="background-color: #22B14C; padding: 30px 20px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">${appName}</h1>
              <p style="margin: 2px 0 0 0; color: #ffffff; font-size: 16px; opacity: 0.9;">Udostępnione pliki</p>
            </div>

            <!-- Content -->
            <div style="padding: 40px 30px;">
              <div style="text-align: center; margin-bottom: 32px;">
                <h2 style="margin: 0 0 12px 0; color: #1f2937; font-size: 24px; font-weight: 600;">Udostępniono Ci pliki</h2>
                <p style="margin: 0; color: #6b7280; font-size: 16px; line-height: 1.6;">
                  <strong style="color: #374151;">${sender}</strong> udostępnił(a) Ci <strong style="color: #374151;">"${shareTitle}"</strong>.
                </p>
              </div>

              <!-- CTA Button -->
              <div style="text-align: center; margin: 32px 0;">
                <a href="${shareLink}" style="display: inline-block; background-color: #22B14C; color: #ffffff; text-decoration: none; padding: 12px 24px; font-weight: 600; font-size: 16px; border: 2px solid #22B14C; border-radius: 8px; transition: all 0.3s ease;">
                  Otwórz udostępnione pliki
                </a>
              </div>

              <!-- Info Box -->
              <div style="background-color: #f9fafb; border-left: 4px solid #22B14C; padding: 16px 20px; margin-top: 32px;">
                <p style="margin: 0; color: #4b5563; font-size: 14px; line-height: 1.5;">
                  <strong>Ważne:</strong> To udostępnienie może mieć datę wygaśnięcia lub limit wyświetleń. Otwórz je jak najszybciej.
                </p>
              </div>
            </div>

            <!-- Footer -->
            <div style="background-color: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;">
                Ta wiadomość została wysłana przez <strong>${appName}</strong>
              </p>
              <p style="margin: 8px 0 0 0; color: #9ca3af; font-size: 12px;">
                Jeśli nie spodziewałeś(aś) się tej wiadomości, możesz ją zignorować.
              </p>
              <p style="margin: 4px 0 0 0; color: #9ca3af; font-size: 10px;">
                Powered by <a href="https://kyantech.com.br" style="color: #9ca3af; text-decoration: none;">Kyantech Solutions</a>
              </p>
            </div>
          </div>
        </body>
        </html>
      `;
  }

  /**
   * Sends the "a file was shared with you" notification.
   *
   * `templateOverride` lets callers (the admin "send test email" action) preview an
   * unsaved draft subject/body instead of reading the persisted `shareNotificationEmail*`
   * config values. Normal share notifications omit it and use the saved config, which
   * falls back to the built-in default template (unchanged) when left empty.
   */
  async sendShareNotification(params: {
    to: string;
    shareLink: string;
    shareName?: string;
    senderName?: string;
    senderEmail?: string;
    expiration?: Date | null;
    message?: string;
    fileCount?: number;
    templateOverride?: { subject?: string; body?: string };
  }) {
    const { to, shareLink, shareName, senderName, senderEmail, expiration, message, fileCount, templateOverride } =
      params;

    const transporter = await this.createTransporter();
    if (!transporter) {
      throw new Error("SMTP is not enabled");
    }

    const fromName = await this.configService.getValue("smtpFromName");
    const fromEmail = await this.configService.getValue("smtpFromEmail");
    const appName = await this.configService.getValue("appName");

    const shareTitle = shareName || "Files";
    const sender = senderName || "Someone";

    let customSubject = templateOverride?.subject ?? "";
    let customBody = templateOverride?.body ?? "";

    if (!templateOverride) {
      customSubject = await this.configService.getValue("shareNotificationEmailSubject").catch(() => "");
      customBody = await this.configService.getValue("shareNotificationEmailBody").catch(() => "");
    }

    const defaultSubject = this.defaultShareNotificationSubject(appName, shareTitle);
    const defaultHtml = this.defaultShareNotificationHtml(appName, sender, shareTitle, shareLink);

    let subject = defaultSubject;
    let html = defaultHtml;

    if (customSubject.trim() || customBody.trim()) {
      const placeholderValues: Record<string, string> = {
        fileName: shareTitle,
        fileCount: String(fileCount ?? 0),
        senderName: sender,
        senderEmail: senderEmail || "",
        recipientEmail: to,
        expiryDate: expiration
          ? expiration.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
          : "No expiration date",
        downloadLink: shareLink,
        message: message || "",
        appName,
      };

      if (customSubject.trim()) {
        subject = renderTemplate(customSubject, placeholderValues);
      }
      if (customBody.trim()) {
        html = renderTemplate(customBody, placeholderValues);
      }
    }

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject,
      html,
    });
  }

  async sendReverseShareBatchFileNotification(
    recipientEmail: string,
    reverseShareName: string,
    fileCount: number,
    fileList: string,
    uploaderName: string
  ) {
    const transporter = await this.createTransporter();
    if (!transporter) {
      throw new Error("SMTP is not enabled");
    }

    const fromName = await this.configService.getValue("smtpFromName");
    const fromEmail = await this.configService.getValue("smtpFromEmail");
    const appName = await this.configService.getValue("appName");

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: recipientEmail,
      subject: `${appName} - ${fileCount} ${plPlural(fileCount, "plik", "pliki", "plików")} przesłano do "${reverseShareName}"`,
      html: `
        <!DOCTYPE html>
        <html lang="pl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${appName} - Powiadomienie o przesłaniu plików</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5; color: #333333;">
          <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); overflow: hidden; margin-top: 40px; margin-bottom: 40px;">
            <!-- Header -->
            <div style="background-color: #22B14C; padding: 30px 20px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">${appName}</h1>
              <p style="margin: 2px 0 0 0; color: #ffffff; font-size: 16px; opacity: 0.9;">Powiadomienie o przesłaniu plików</p>
            </div>
            
            <!-- Content -->
            <div style="padding: 40px 30px;">
              <div style="text-align: center; margin-bottom: 32px;">
                <h2 style="margin: 0 0 12px 0; color: #1f2937; font-size: 24px; font-weight: 600;">Przesłano nowe pliki</h2>
                <p style="margin: 0; color: #6b7280; font-size: 16px; line-height: 1.6;">
                  <strong style="color: #374151;">${uploaderName}</strong> przesłał(a) <strong style="color: #374151;">${fileCount} ${plPlural(fileCount, "plik", "pliki", "plików")}</strong> do Twojego odbioru plików <strong style="color: #374151;">"${reverseShareName}"</strong>.
                </p>
              </div>
              
              <!-- File List -->
              <div style="background-color: #f9fafb; border-radius: 8px; padding: 16px; margin: 32px 0; border-left: 4px solid #22B14C;">
                <p style="margin: 0 0 8px 0; color: #374151; font-size: 14px;"><strong>Pliki (${fileCount}):</strong></p>
                <ul style="margin: 0; padding-left: 20px; color: #6b7280; font-size: 14px; line-height: 1.5;">
                   ${fileList
                     .split(", ")
                     .map((file) => `<li style="margin: 4px 0;">${file}</li>`)
                     .join("")}
                 </ul>
              </div>
              
              <!-- Info Text -->
              <div style="text-align: center; margin-top: 32px;">
                <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                  Pliki są dostępne i można nimi zarządzać w panelu głównym.
                </p>
              </div>
              
            </div>
            
            <!-- Footer -->
            <div style="background-color: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;">
                Ta wiadomość została wysłana przez <strong>${appName}</strong>
              </p>
              <p style="margin: 8px 0 0 0; color: #9ca3af; font-size: 12px;">
                Jeśli nie spodziewałeś(aś) się tej wiadomości, możesz ją zignorować.
              </p>
              <p style="margin: 4px 0 0 0; color: #9ca3af; font-size: 10px;">
                Powered by <a href="https://kyantech.com.br" style="color: #9ca3af; text-decoration: none;">Kyantech Solutions</a>
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
  }

  async sendExpirationDeletionWarning(
    to: string,
    itemName: string,
    itemType: "share" | "reverseShare",
    deletionDate: Date,
    daysRemaining: number
  ) {
    const transporter = await this.createTransporter();
    if (!transporter) {
      throw new Error("SMTP is not enabled");
    }

    const fromName = await this.configService.getValue("smtpFromName");
    const fromEmail = await this.configService.getValue("smtpFromEmail");
    const appName = await this.configService.getValue("appName");

    const title = itemName || "Bez nazwy";
    const formattedDate = deletionDate.toLocaleDateString("pl-PL", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const rs = itemType === "reverseShare"; // odbiór plików = rodzaj męski, udostępnienie = nijaki
    const itemLabel = rs ? "odbiór plików" : "udostępnienie";
    const [your, expired, deleted] = rs ? ["Twój", "wygasł", "usunięty"] : ["Twoje", "wygasło", "usunięte"];
    const daysLabel = `${daysRemaining} ${plPlural(daysRemaining, "dzień", "dni", "dni")}`;

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: `${appName} - "${title}" zostanie ${deleted} za ${daysLabel}`,
      html: `
        <!DOCTYPE html>
        <html lang="pl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${appName} - Ostrzeżenie o usunięciu</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5; color: #333333;">
          <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); overflow: hidden; margin-top: 40px; margin-bottom: 40px;">
            <!-- Header -->
            <div style="background-color: #E4572E; padding: 30px 20px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">${appName}</h1>
              <p style="margin: 2px 0 0 0; color: #ffffff; font-size: 16px; opacity: 0.9;">Ostrzeżenie o usunięciu</p>
            </div>

            <!-- Content -->
            <div style="padding: 40px 30px;">
              <div style="text-align: center; margin-bottom: 32px;">
                <h2 style="margin: 0 0 12px 0; color: #1f2937; font-size: 24px; font-weight: 600;">${your} ${itemLabel} wkrótce zostanie ${deleted}</h2>
                <p style="margin: 0; color: #6b7280; font-size: 16px; line-height: 1.6;">
                  ${your} ${itemLabel} <strong style="color: #374151;">"${title}"</strong> ${expired} i wraz z plikami zostanie trwale usunięte <strong style="color: #374151;">${formattedDate}</strong> (za ${daysLabel}).
                </p>
              </div>

              <!-- Info Box -->
              <div style="background-color: #fff7ed; border-left: 4px solid #E4572E; padding: 16px 20px; margin-top: 8px;">
                <p style="margin: 0; color: #4b5563; font-size: 14px; line-height: 1.5;">
                  <strong>Co możesz zrobić:</strong> jeśli nadal potrzebujesz tych plików, zaloguj się i utwórz nowe udostępnienie, przedłuż termin ważności albo pobierz pliki przed datą usunięcia. Pliki użyte w innym aktywnym udostępnieniu nie zostaną usunięte.
                </p>
              </div>
            </div>

            <!-- Footer -->
            <div style="background-color: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;">
                Ta wiadomość została wysłana przez <strong>${appName}</strong>
              </p>
              <p style="margin: 8px 0 0 0; color: #9ca3af; font-size: 12px;">
                To automatyczne powiadomienie wynikające z ustawień czyszczenia miejsca.
              </p>
              <p style="margin: 4px 0 0 0; color: #9ca3af; font-size: 10px;">
                Powered by <a href="https://kyantech.com.br" style="color: #9ca3af; text-decoration: none;">Kyantech Solutions</a>
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
  }

  async sendShareDownloadNotification(
    to: string,
    fileName: string,
    shareName: string | null,
    ipAddress: string | null
  ) {
    const transporter = await this.createTransporter();
    if (!transporter) {
      throw new Error("SMTP is not enabled");
    }

    const fromName = await this.configService.getValue("smtpFromName");
    const fromEmail = await this.configService.getValue("smtpFromEmail");
    const appName = await this.configService.getValue("appName");

    const title = shareName || "Twojego udostępnienia";
    const when = new Date().toLocaleString("pl-PL", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: `${appName} - "${fileName}" został pobrany`,
      html: `
        <!DOCTYPE html>
        <html lang="pl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${appName} - Powiadomienie o pobraniu</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5; color: #333333;">
          <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); overflow: hidden; margin-top: 40px; margin-bottom: 40px;">
            <div style="background-color: #16A34A; padding: 30px 20px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">${appName}</h1>
              <p style="margin: 2px 0 0 0; color: #ffffff; font-size: 16px; opacity: 0.9;">Powiadomienie o pobraniu</p>
            </div>

            <div style="padding: 40px 30px;">
              <div style="text-align: center; margin-bottom: 32px;">
                <h2 style="margin: 0 0 12px 0; color: #1f2937; font-size: 24px; font-weight: 600;">Twój plik został pobrany</h2>
                <p style="margin: 0; color: #6b7280; font-size: 16px; line-height: 1.6;">
                  <strong style="color: #374151;">${fileName}</strong> z ${title} został pobrany ${when}${
                    ipAddress ? ` z adresu IP <strong style="color: #374151;">${ipAddress}</strong>` : ""
                  }.
                </p>
              </div>
            </div>

            <div style="background-color: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;">
                Ta wiadomość została wysłana przez <strong>${appName}</strong>
              </p>
              <p style="margin: 8px 0 0 0; color: #9ca3af; font-size: 12px;">
                Te powiadomienia można wyłączyć w Ustawieniach.
              </p>
              <p style="margin: 4px 0 0 0; color: #9ca3af; font-size: 10px;">
                Powered by <a href="https://kyantech.com.br" style="color: #9ca3af; text-decoration: none;">Kyantech Solutions</a>
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
  }

  async sendInfectedFileNotification(
    to: string,
    fileName: string,
    threatName: string | null,
    action: "quarantine" | "delete"
  ) {
    const transporter = await this.createTransporter();
    if (!transporter) {
      throw new Error("SMTP is not enabled");
    }

    const fromName = await this.configService.getValue("smtpFromName");
    const fromEmail = await this.configService.getValue("smtpFromEmail");
    const appName = await this.configService.getValue("appName");

    const threatLabel = threatName || "nieznane zagrożenie";
    const actionLabel =
      action === "delete"
        ? "Plik został trwale usunięty."
        : "Plik został poddany kwarantannie i nie można go już pobrać.";

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: `${appName} - Wykryto złośliwe oprogramowanie w "${fileName}"`,
      html: `
        <!DOCTYPE html>
        <html lang="pl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${appName} - Wykryto złośliwe oprogramowanie</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5; color: #333333;">
          <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); overflow: hidden; margin-top: 40px; margin-bottom: 40px;">
            <div style="background-color: #dc2626; padding: 30px 20px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">${appName}</h1>
              <p style="margin: 2px 0 0 0; color: #ffffff; font-size: 16px; opacity: 0.9;">Wykryto złośliwe oprogramowanie</p>
            </div>

            <div style="padding: 40px 30px;">
              <div style="text-align: center; margin-bottom: 32px;">
                <h2 style="margin: 0 0 12px 0; color: #1f2937; font-size: 24px; font-weight: 600;">Przesłany przez Ciebie plik został uznany za zainfekowany</h2>
                <p style="margin: 0; color: #6b7280; font-size: 16px; line-height: 1.6;">
                  Skan antywirusowy wykrył <strong style="color: #dc2626;">${threatLabel}</strong> w pliku <strong style="color: #374151;">"${fileName}"</strong>. ${actionLabel}
                </p>
              </div>

              <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 16px 20px; margin-top: 8px;">
                <p style="margin: 0; color: #4b5563; font-size: 14px; line-height: 1.5;">
                  <strong>Co możesz zrobić:</strong> jeśli uważasz, że to fałszywy alarm, skontaktuj się z administratorem. W przeciwnym razie upewnij się, że źródło pliku jest godne zaufania, zanim prześlesz go ponownie.
                </p>
              </div>
            </div>

            <div style="background-color: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;">
                Ta wiadomość została wysłana przez <strong>${appName}</strong>
              </p>
              <p style="margin: 8px 0 0 0; color: #9ca3af; font-size: 12px;">
                To automatyczne powiadomienie wynikające z ustawień skanowania antywirusowego.
              </p>
              <p style="margin: 4px 0 0 0; color: #9ca3af; font-size: 10px;">
                Powered by <a href="https://kyantech.com.br" style="color: #9ca3af; text-decoration: none;">Kyantech Solutions</a>
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
  }
}
