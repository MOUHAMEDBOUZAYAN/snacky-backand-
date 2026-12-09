import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { Env } from '../config/env.validation';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly mailFrom: string | null;

  constructor(private readonly config: ConfigService<Env, true>) {
    const host = this.config.get('SMTP_HOST', { infer: true })?.trim();
    const port = this.config.get('SMTP_PORT', { infer: true });
    const user = this.config.get('SMTP_USER', { infer: true })?.trim();
    const pass = this.config.get('SMTP_PASS', { infer: true })?.trim();
    const from = this.config.get('MAIL_FROM', { infer: true })?.trim();

    if (host && port && user && pass && from) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.mailFrom = from;
    } else {
      this.transporter = null;
      this.mailFrom = null;
      this.logger.warn(
        'SMTP not fully configured (SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/MAIL_FROM) — using console log dev fallback',
      );
    }
  }

  async sendPasswordResetCode(email: string, code: string): Promise<void> {
    const subject = 'Snacky — Code de réinitialisation du mot de passe';

    if (!this.transporter || !this.mailFrom) {
      this.logger.log(
        `[mail-dev-fallback] to=${email} subject="${subject}" code=${code}`,
      );
      return;
    }

    const text = [
      'Bonjour,',
      '',
      `Votre code de réinitialisation Snacky est : ${code}`,
      'Ce code est valable pendant 15 minutes.',
      '',
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
    ].join('\n');

    const html = `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #1f2937;">
        <h2 style="color: #ea580c;">Snacky</h2>
        <p>Bonjour,</p>
        <p>Voici votre code de réinitialisation du mot de passe :</p>
        <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px; background: #fff7ed; padding: 14px 20px; border-radius: 10px; text-align: center; color: #c2410c;">
          ${code}
        </p>
        <p>Ce code expire dans <strong>15 minutes</strong>.</p>
        <p style="font-size: 12px; color: #6b7280;">Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.</p>
      </div>
    `;

    await this.transporter.sendMail({
      from: this.mailFrom,
      to: email,
      subject,
      text,
      html,
    });
  }
}
