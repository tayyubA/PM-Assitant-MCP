@echo off
echo ================================================================================
echo Outlook MCP OAuth Server
echo ================================================================================
echo.
echo Starting authentication server on http://localhost:3333
echo.
echo Keep this window open while using Claude Desktop
echo Press Ctrl+C to stop the server
echo.
echo ================================================================================
echo.

cd /d E:\Techanzy-Dev\outlook-mcp
node outlook-auth-server.js
