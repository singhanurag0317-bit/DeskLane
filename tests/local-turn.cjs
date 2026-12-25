const Turn=require('node-turn')
new Turn({listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],listeningPort:3478,authMech:'long-term',credentials:{test:'test'},debugLevel:'ERROR'}).start()
