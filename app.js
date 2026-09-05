/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const path = require("node:path");

process.env.NODE_ENV = "production";

const standaloneServer = path.join(__dirname, ".next", "standalone", "server.js");

require(standaloneServer);
