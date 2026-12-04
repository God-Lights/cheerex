export type User = {
  id: string;
  email: string;
  username: string;
  nickname: string;
  emailVerified: boolean;
};

export type Env = {
  DB: D1Database;
  PHOTOS: R2Bucket;
  WRITE_LIMIT?: RateLimit;
  APP_ORIGIN: string;
  GL_ACCOUNT_KEY: string;
  ADMIN_USER_IDS?: string;
  DEV_USER_ID?: string;
};

export type AppEnv = { Bindings: Env; Variables: { user: User | null } };
