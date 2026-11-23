#!/bin/sh
set -eu

echo "Running database migrations..."
node ./node_modules/typeorm/cli.js -d ./dist/src/database/data-source.js migration:run

echo "Starting Qaryati backend..."
exec node ./dist/src/main.js