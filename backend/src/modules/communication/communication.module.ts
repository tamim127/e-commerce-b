import { Module } from "@nestjs/common";
import { MailModule } from "@/modules/mail/mail.module";
import { AdminCommunicationController, PublicCommunicationController } from "./communication.controller";
import { CommunicationService } from "./communication.service";

@Module({
  imports: [MailModule],
  controllers: [PublicCommunicationController, AdminCommunicationController],
  providers: [CommunicationService],
})
export class CommunicationModule {}
