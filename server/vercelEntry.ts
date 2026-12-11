import {createApiApp} from './apiApp.ts';

const app = createApiApp();

export const config = {
  api: {
    bodyParser: false,
  },
};

export default app;
