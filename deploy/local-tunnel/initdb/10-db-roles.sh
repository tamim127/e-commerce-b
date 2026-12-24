#!/bin/sh
# Runs once, when the database volume is created (docker-entrypoint-initdb.d). The script it calls is also what
# apply-db-roles.ps1 runs for an already existing database.
sh /opt/kb/db-roles-apply.sh
