# B1 信号存储局部证据

范围为独立存储切片，不是 HTTP 信号服务。调用者必须在服务端认证作者并把凭证限定的 revision 与 authorId 作为可信主体传入；模块会比较请求 revision，验证策略归属、当前已发布版本及已验证来源。数据库仅供可信服务端访问，不提供 RLS。未实现 HTTP 凭证签发或校验、路由、HTTP 幂等、跟随者分发或逐用户执行隔离。

实现使用策略行事务锁串行化同策略信号和发布，来源行共享锁防止并发撤销；revision 和 signalId 唯一，同 revision sequence 唯一且新信号严格递增（允许跳号）。相同内容重试返回原 acceptedAt，即使信号后来过期；新信号要求 observedAt 不晚于数据库当前时间且 expiresAt 严格晚于当前时间和 observedAt。时间输入限定毫秒精度 UTC 格式，交易对限定 BTC/USDT。未覆盖旧已发布版本仍有跟随者时的信号处理：此实现只接受当前发布指针，需在接入前确定迁移规则。

## 测试证据

先新增测试并执行 Jest，退出码 1，原因是 signal-store 模块不存在；测试套件未运行，并非断言级红灯。随后实现。集成测试最初通过后，将可信主体扩展为 authorId 加 revisionId，在另一个新建空库中复验：PostgreSQL 16 Alpine，独立 Docker 容器 `tradefi-signals-isolated-test`，`--network none`、无挂载、无发布端口；使用容器内 loopback 和 docker exec 管道，未连接原数据库。依次执行 `scripts/tradefi-b1.sql`、`scripts/tradefi-signals.sql` 成功；Jest 1 suite、3 tests 通过，覆盖接受、同体重试、异体冲突、作者隔离、过期/时序/字段和并发同号异体。类型检查和 ESLint 均退出码 0。并发测试仅验证结果，不证明锁等待的具体时序；未测试数据库故障或所有边界。首次尝试本机 initdb 失败：本机 libpq 没有 postgres 服务端；随后改用独立容器。

执行使用空环境 `env -i`，未读取 dotenv 或密钥。测试固定使用上述容器及 `signal_test_final` 数据库，会插入固定测试数据，重复运行前需要在隔离容器中另建空库并相应调整测试目标；不得指向现有数据库。隔离容器及测试数据保留，`/tmp/tradefi-sol-signals-isolated` 是失败尝试留下的空目录。未运行外网测试、部署、提交或推送。
