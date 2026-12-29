---
title: "[安卓移植] FLOWERS 四季-はなにわ"
date: 2026-12-29
---
# はなにわ

怀着激动的心情，我想向你介绍自己最近开发的项目: [hananiwa](https://github.com/Duskydream/hananiwa)

大概很早之前，我就想过要做 FLOWERS 的原生安卓移植，但是想来为了避免重复造轮子就没有做过。前不久受到 [AliceHub](https://github.com/TomorrowX6/AliceHub) 的启发，可以做一个只移植引擎的平台，在其内部提供下载资源和诸多功能，于是就有了 はなにわ（Hananiwa），名字当然是取自我自己的博客 [祈りの花庭](https://www.lxzm.space/)。

![游戏内效果图](https://pic2.imgdb.cn/i/035N73VOthmS5B7O9pZVKt.png)

技术栈依旧是我们的老熟人 Python+JS，由于 IG 社对花的封装做得很干净，也没有像做恋狱重置版那样对包文件加密，所以移植起来总体很顺利。

不过令人头疼的是，如何才能去掉前端明显的 AI 味。偶然想起从前在图书馆翻到的植物图鉴。

![欧石楠杜鹃|517](https://pic2.imgdb.cn/i/035N7HUiQzLmPTuu0x5SJD.jpg)

于是试着让 AI 实现了一版水彩图鉴式的前端，顺手改了下配色。大概就是这样~

![前端](https://pic2.imgdb.cn/i/035N73Lokq7kNJujtzTlKX.png)

后期还想加入更多有用和好玩的功能，比如植入一个对于圣彗星兰汉化组 FLOWERS 大百科的阅读器/写一个花学研究笔记…….欢迎提 Issue 和 Feat！

![spring|401](https://pic2.imgdb.cn/i/035N74wpT8WRZeUZdTwpzM.png)
![summer|423](https://pic2.imgdb.cn/i/035N74xJyopVksFP2NEpMF.png)
![autumn|470](https://pic2.imgdb.cn/i/035N74wAQYRIhNhY63Ysco.png)
![winter|534](https://pic2.imgdb.cn/i/035N74xrtsPgYW2MiKj0an.png)