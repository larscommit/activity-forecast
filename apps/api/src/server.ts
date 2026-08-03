import { createServer } from 'node:http';
import { createSchema, createYoga } from 'graphql-yoga';
import { createGeocodingClient } from './clients/openMeteoGeocodingClient.js';
import { createForecastClient } from './clients/openMeteoForecastClient.js';
import { createMarineClient } from './clients/openMeteoMarineClient.js';
import { createForecastService } from './services/forecastService.js';
import { createResolvers } from './graphql/resolvers.js';
import { typeDefs } from './graphql/schema.js';
import { env } from './config/env.js';

export function buildYoga() {
  const geocodingClient = createGeocodingClient();
  const forecastService = createForecastService({
    forecastClient: createForecastClient(),
    marineClient: createMarineClient(),
  });

  return createYoga({
    schema: createSchema({
      typeDefs,
      resolvers: createResolvers({ geocodingClient, forecastService }),
    }),
    graphqlEndpoint: '/graphql',
    landingPage: false,
    graphiql: { title: 'Activity Forecast API' },
    cors: { origin: '*', methods: ['GET', 'POST', 'OPTIONS'] },
  });
}

const yoga = buildYoga();
const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }
  void yoga(req, res);
});

server.listen(env.apiPort, () => {
  console.info(`[api] GraphQL ready at http://localhost:${env.apiPort}/graphql`);
  console.info(`[api] GraphiQL explorer available at the same URL in a browser`);
});
