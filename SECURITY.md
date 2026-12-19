# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use **Security › Report a vulnerability**
on the repository page. Only the maintainer can see the report.

Only the latest release is supported.

## What Vrigo protects, and what it does not

**Your books are plain files** in `Documents/VRIGO`. Anyone who can use your Windows account can
read them.

**The book lock is not encryption.** A locked book asks for its password before opening in the app
and is closed to AI connections, but its files on disk are not encrypted.

**API keys** you enter for an AI service are stored in plain text in the app's local settings file.
Do not share that file.

**AI is opt-in.** With AI off, Vrigo sends your text nowhere. With it on, the relevant part of the
text goes to the provider you chose, under that provider's terms.

## Connections from AI apps (MCP)

The connection is **off by default**. When you turn it on:

- the server listens on `127.0.0.1` only, so other computers cannot reach it;
- every request needs a random token, which you can renew at any time;
- requests with a foreign `Host` or `Origin` header are refused, so web pages cannot call it;
- deleting anything, restoring an older version, or changing which AI service receives your API key
  needs your approval in a dialog; no answer within two minutes means no;
- locked books cannot be read or changed;
- before a scene's text is replaced, a snapshot of the book is taken.

- API keys cannot be read or changed through the connection.

An app you connect can still **read and edit** your unlocked books, and change app settings, without
asking each time. Connect only apps you trust.
