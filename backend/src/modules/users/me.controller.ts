import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser, type AuthenticatedUser } from "@/common/contracts";
import { AddressesService, type AddressView } from "./addresses.service";
import { AddressDto, UpdateAddressDto, UpdateProfileDto } from "./dto/users.dto";
import { ProfileService, type ProfileView } from "./profile.service";

/** Signed-in customer's own data. Default-deny guard applies (no decorator = session required). */
@ApiTags("me")
@Controller("me")
export class MeController {
  constructor(
    private readonly profile: ProfileService,
    private readonly addresses: AddressesService,
  ) {}

  @Get("profile")
  getProfile(@CurrentUser() user: AuthenticatedUser): Promise<ProfileView> {
    return this.profile.get(user.id);
  }

  @Patch("profile")
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto): Promise<ProfileView> {
    return this.profile.update(user, dto);
  }

  @Get("addresses")
  listAddresses(@CurrentUser() user: AuthenticatedUser): Promise<AddressView[]> {
    return this.addresses.list(user.id);
  }

  @Post("addresses")
  @HttpCode(201)
  createAddress(@CurrentUser() user: AuthenticatedUser, @Body() dto: AddressDto): Promise<AddressView> {
    return this.addresses.create(user.id, dto);
  }

  @Patch("addresses/:id")
  updateAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAddressDto,
  ): Promise<AddressView> {
    return this.addresses.update(user.id, id, dto);
  }

  @Delete("addresses/:id")
  @HttpCode(204)
  async deleteAddress(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    await this.addresses.remove(user.id, id);
  }

  @Post("addresses/:id/default")
  @HttpCode(200)
  setDefault(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string): Promise<AddressView> {
    return this.addresses.setDefault(user.id, id);
  }
}
