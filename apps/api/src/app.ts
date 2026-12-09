import express, { type Express, type Request, type Response } from 'express';

const app: Express = express();
const port = 5000;

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});
app.get('/profile', (req: Request, res: Response) => {
  res.send({
    name: 'sakib',
    email: 'abc@email.com',
    photo: 'cccc',
  });
});

app.listen(port, () => {
  // eslint-disable-next-line no-console -- replaced by the pino logger in task B1
  console.log(`mistri-service app listening on port ${port}`);
});
