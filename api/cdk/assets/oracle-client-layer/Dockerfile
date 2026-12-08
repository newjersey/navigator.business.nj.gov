FROM public.ecr.aws/lambda/nodejs:22

ARG ORACLEDB_VERSION=26.0.0
ARG INSTANT_CLIENT_URL=https://download.oracle.com/otn_software/linux/instantclient/1933000/instantclient-basiclite-linux.x64-19.33.0.0.0dbru.zip

RUN dnf install -y findutils libaio libnsl unzip zip && dnf clean all

WORKDIR /opt/layer/nodejs
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund "oracledb@${ORACLEDB_VERSION}" \
  && rm package.json package-lock.json \
  && find node_modules/oracledb/build/Release -name "*.node" ! -name "*linux-x64*" -delete

# Only the libraries the OCI C client loads: no OCCI (C++), JDBC, or tools. libaio and libnsl are
# Instant Client dependencies absent from the Lambda runtime. node-oracledb loads "libclntsh.so",
# which must be a symlink: a renamed copy fails at connect with ORA-01804 (timezone data).
RUN curl -fsSL -o /tmp/instantclient.zip "$INSTANT_CLIENT_URL" \
  && unzip -q /tmp/instantclient.zip -d /tmp \
  && mkdir /opt/layer/lib \
  && cd /tmp/instantclient_19_* \
  && cp -L libclntsh.so.19.1 libclntshcore.so.19.1 libnnz19.so libociicus.so libipc1.so libmql1.so \
    /opt/layer/lib/ \
  && ln -s libclntsh.so.19.1 /opt/layer/lib/libclntsh.so \
  && cp -L /usr/lib64/libaio.so.1 /usr/lib64/libnsl.so.1 /opt/layer/lib/ \
  && rm -rf /tmp/instantclient*

# CDK bundling runs a command in this image to zip /opt/layer into /asset-output, so the Lambda
# runtime entrypoint is cleared.
ENTRYPOINT []
