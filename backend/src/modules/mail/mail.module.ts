import { Global, Module } from "@nestjs/common";
import { MailService } from "./mail.service";
import { createTransport, MAIL_TRANSPORT } from "./mail.transport";

/** Global so any module can inject MailService without importing MailModule. */
@Global()
@Module({
  providers: [{ provide: MAIL_TRANSPORT, useFactory: () => createTransport(process.env) }, MailService],
  exports: [MailService],
})
export class MailModule {}
