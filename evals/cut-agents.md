# The two agents that were cut

Four agents were built. Two are still here.

**Broker Writer** drafted the email asking a broker for missing items. It added filler, once left out the client's name, and once returned broken data. The wording barely changes from file to file, so a template does it now (`lib/broker-email.js`).

**Briefer** wrote the summary at the top of each file. In its first version it moved a clean file to "ask the broker" because of the opening hours. Later versions were not allowed to touch the suggestion, but they still made up rules. From the last run on 34 files:

| File | What the Briefer wrote | What the guide says |
|---|---|---|
| Harlan Freight | "The guide says to decline if another location outside Indiana is included." | We write in 14 states |
| Locke Bakery Supply | "The guide says to decline if storage and dust control measures for flour and sugar are unsatisfactory." | No such rule |
| Brightwater Dental | "The guide says to decline if five-year claims history cannot be provided." | A three-year-old business only needs three years |
| Stanhope Paper | "The guide says to decline if the broker does not send a corrected values schedule." | It goes back to the broker |

An underwriter would have no reason to doubt those lines. The summary is now put together by code from facts that have already been checked (`summarise` in `lib/pipeline.js`).

The two agents that stayed do the part code cannot do: read a stranger's paperwork and notice when it does not hold together.
