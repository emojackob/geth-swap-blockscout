FROM node:16.20.2-bullseye AS build
WORKDIR /exchange
# Pinned upstream commit retained in an archive fork of pancake-swap-interface-v1.
ADD https://codeload.github.com/baby636/pancake-swap-interface-v1/tar.gz/47ad7b46b7fe2aa75516d32041c1a661e2706bfd /tmp/exchange.tgz
RUN echo "693ed5860b821cabc52fd85f44e699cd4ed60fc4552bff1b6f271a738e5133da  /tmp/exchange.tgz" | sha256sum -c - \
 && tar xzf /tmp/exchange.tgz --strip-components=1
RUN yarn install --production=false --ignore-scripts --ignore-engines --frozen-lockfile
COPY local-network.patch configure-sdk.cjs /tmp/
RUN git apply /tmp/local-network.patch && node /tmp/configure-sdk.cjs
RUN grep -q 'process.env.REACT_APP_NETWORK_URL' src/connectors/index.ts \
 && sed -i 's|process.env.REACT_APP_NETWORK_URL|`http://${window.location.hostname}:8545`|g' src/connectors/index.ts
ENV REACT_APP_CHAIN_ID=56056 GENERATE_SOURCEMAP=false DISABLE_ESLINT_PLUGIN=true
COPY token-catalog.patch /tmp/
RUN git apply /tmp/token-catalog.patch
RUN ./node_modules/.bin/react-scripts build && cp LICENSE build/LICENSE

FROM nginx:1.27-alpine
RUN apk add --no-cache jq
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /exchange/build /usr/share/nginx/html
COPY --chmod=755 start.sh /docker-entrypoint.d/40-local-contracts.sh
