# 通过 JSON 维护参数和键位

在 [src/data/categories](../src/data/categories) 找到对应的分类文件，修改后重新运行 `pnpm dev`。发布版需要重新执行 `pnpm build`。这两条命令都会先运行 `pnpm data:prepare`，从项目已固定的游戏数据生成索引。请保留自动生成的索引变更，无需手动编辑 `src/data/generated`。

| 分类         | 文件                                                      | 分类         | 文件                                                        |
| ------------ | --------------------------------------------------------- | ------------ | ----------------------------------------------------------- |
| 鼠标与灵敏度 | [mouse.json](../src/data/categories/mouse.json)           | 准星与瞄准镜 | [crosshair.json](../src/data/categories/crosshair.json)     |
| 持枪视角     | [viewmodel.json](../src/data/categories/viewmodel.json)   | 键盘与鼠标   | [keys.json](../src/data/categories/keys.json)               |
| 雷达         | [radar.json](../src/data/categories/radar.json)           | HUD 与界面   | [hud.json](../src/data/categories/hud.json)                 |
| 声音与语音   | [audio.json](../src/data/categories/audio.json)           | 网络与性能   | [performance.json](../src/data/categories/performance.json) |
| 游戏偏好     | [game.json](../src/data/categories/game.json)             | 观战与计分板 | [spectator.json](../src/data/categories/spectator.json)     |
| 手柄设置     | [controller.json](../src/data/categories/controller.json) | 高级配置     | [advanced.json](../src/data/categories/advanced.json)       |

## 新增、修改和删除

下面的示例可追加到 `radar.json` 的 `parameters` 数组。固定快照中该变量为布尔值，默认开启。示例没有加入正式参数列表。

```json
{
  "name": "cl_hud_radar_map_additive",
  "label": { "en": "Additive radar blending", "zh": "雷达地图叠加混合" },
  "section": "map-visibility-and-orientation"
}
```

1. **新增**时，将定义放入目标分组。[固定快照](../public/data/console-snapshot.json)中已收录的 ConVar 可仅填 `name`、`label`、`section`。未收录的参数需指定 `type`，新工作区要有初始值时请填写 `defaultValue`。数组顺序决定常规 CFG 输出顺序。导入的 CFG 中存在指令依赖时保留原顺序。
2. **修改**文案、范围、选项、单位或分组时，直接修改对应字段。尽量保持 `name` 不变。确认旧名含义相同时，可把旧名加入 `aliases` 以支持重新导入旧文件。修改默认值后用新建工作区验证，已有草稿保留已保存的值。
3. **删除**时移除整条定义。删除编辑器定义不改变上游快照。旧版 VCFG 字段如果只需要在导入报告中识别，请按下文维护导入规则。

## 参数字段

| 字段                                                              | 用法                                                                                                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `name`、`label`、`section`                                        | 必填。使用小写正式指令名、含 `en` 和 `zh` 的标签，以及当前文件的分组 ID。                                                               |
| `type`                                                            | 匹配快照中的 ConVar 时可省略。布尔值、数字、其他类型依次推断为 `boolean`、`number`、`string`。也可显式指定 `range`、`enum` 或 `color`。 |
| `defaultValue`                                                    | 工作区已有值优先，其次为本地预设，最后是引擎默认值。用字符串保留精度，如 `"0.0400"`。布尔值可用 `"0"` 或 `"1"`。                        |
| `min`、`max`、`step`                                              | 数值上下限可分别从快照继承，本地定义优先。滑块需要递增的上下限，步长应大于零。整数型变量要求整数值和步长。                              |
| `options`                                                         | 枚举必填。每项包含唯一的字符串 `value` 和双语 `label`。如有默认值，须与选项值对应。                                                     |
| `core`                                                            | 默认 `false`。设为 `true` 后参与核心模式导出。                                                                                          |
| `aliases`、`storageKeys`                                          | 分别保存同义别名和已确认映射关系的 VCFG 版本字段名。名称在所有分类中须唯一，匹配时忽略大小写。                                          |
| `description`、`suggested`、`unit`、`zeroLabel`、`inactiveNotice` | 双语说明、搜索推荐、单位、零值说明和关闭时的双语提示。                                                                                  |

分类的 `label` 和 `desc` 用于界面，`heading` 用于 CFG 标题。分组在 `sections` 中定义，`collapsed` 控制默认折叠，`exportGroup` 控制导出页分组。

## 独立的 VCFG 导入规则

分类文件只定义可编辑参数。需要保留原始单位、没有可靠转换方式的旧版字段，在 [import-rules.json](../src/data/import-rules.json) 的 `deprecatedVcfgFields` 数组中填写小写字段名。当前列表包含七个旧版准星字段。

导入 VCFG 时，已有明确映射的字段按映射转换。命中上述列表的未映射字段会在报告中保留原始名称、值和来源，不会写入工作区参数或生成指令。直接导入 CFG 和手动输入同名指令不受该列表影响。设备标识符等敏感字段仍由[隐私规则](../src/data/console-policy.json)处理。

参数数据库只列出上游快照中的条目。只在本地定义的参数仍可在对应分类编辑、用于键位补全和导出。

## 预览和键位

- **CFG 预览**按实际输出行定位。正常导出的新参数无需额外设置。没有导出行时会提示原因或指出缺少目标。
- **图形预览**通过 `preview` 指定输入用途。沿用现有用途时可替换关联的参数名。枚举的 `options[].visual` 定义图形表现。RGB 分组的 `rgb` 与三个输入的前缀对应，如 `color.r`、`color.g`、`color.b`。缺少通道时仍可单独编辑其他通道。颜色预设由 `colorPresets` 提供。
- **键位**在 `keys.json` 维护。`defaults` 保存原始按键和指令对，`groups` 和 `actions` 管理动作分类与别名，`requiredForOverwrite` 标识覆盖导出必须保留的动作。`inputs` 和 `inputGroups` 定义按键、扫描码、鼠标按钮、搜索词及分组。`layout` 定义键盘位置和尺寸，列宽按标准键宽的四分之一计算。删除实体键时也要检查对应的默认绑定和布局引用。
- **自定义指令**允许自由输入，已启用的普通指令按所选范围导出。数据库是否收录、游戏标志都不影响导出。语法、隐私、清空键位、写文件和别名依赖等检查见[转换规则](CONVERSION-RULES.md)。

已有控件和预览能力内的参数变更只需维护 JSON。新增控件类型、全新的预览算法或文件语法需要扩展程序。配置校验失败时，按报错中的文件、序号和名称定位。可用 `pnpm data:prepare`、`pnpm data:verify` 和 `pnpm test` 验证数据，再运行 `pnpm test:e2e` 检查编辑、定位和导出。
