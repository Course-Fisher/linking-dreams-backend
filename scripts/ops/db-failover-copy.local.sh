#!/usr/bin/env bash
set -euo pipefail

export PRIMARY_URL='postgresql://neondb_owner:npg_niBJA5S1IvTc@ep-restless-waterfall-athw9c4z-pooler.c-9.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
export STANDBY_URL='postgresql://neondb_owner:npg_OazLsTy2o6Sp@ep-cool-haze-azp7ro1g-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'

cd "$(dirname "${BASH_SOURCE[0]}")"
./db-failover-copy.sh
