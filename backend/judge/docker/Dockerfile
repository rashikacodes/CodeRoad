FROM ubuntu:24.04
RUN apt-get update \
 && apt-get install -y --no-install-recommends g++ coreutils \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -u 10001 -M -s /usr/sbin/nologin runner
WORKDIR /work
