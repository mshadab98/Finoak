import type { PublicUser } from '../users/user.entity.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: PublicUser;
  }
}
