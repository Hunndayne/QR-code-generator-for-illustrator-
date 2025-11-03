/**
 * QR Code Generator for Adobe Illustrator
 * Copy this file to C:\Program Files\Adobe\Adobe Illustrator 20xx\Presets\en_GB\Scripts
 * Version: 1.0
 */

// QR Code Library - Simplified version
var QRCode = (function() {
    // QR Code constants
    var MODE_8BIT_BYTE = 1 << 2;
    var ERROR_CORRECT_L = 1;
    var ERROR_CORRECT_M = 0;
    var ERROR_CORRECT_Q = 3;
    var ERROR_CORRECT_H = 2;

    function QR8bitByte(data) {
        this.mode = MODE_8BIT_BYTE;
        this.data = data;
    }

    QR8bitByte.prototype = {
        getLength: function() {
            return this.data.length;
        },
        write: function(buffer) {
            for (var i = 0; i < this.data.length; i++) {
                buffer.put(this.data.charCodeAt(i), 8);
            }
        }
    };

    function QRCode(typeNumber, errorCorrectLevel) {
        this.typeNumber = typeNumber;
        this.errorCorrectLevel = errorCorrectLevel;
        this.modules = null;
        this.moduleCount = 0;
        this.dataCache = null;
        this.dataList = [];
    }

    QRCode.prototype = {
        addData: function(data) {
            var newData = new QR8bitByte(data);
            this.dataList.push(newData);
            this.dataCache = null;
        },
        
        make: function() {
            if (this.typeNumber < 1) {
                var typeNumber = 1;
                for (typeNumber = 1; typeNumber < 40; typeNumber++) {
                    var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);
                    var buffer = new QRBitBuffer();
                    var totalDataCount = 0;
                    for (var i = 0; i < rsBlocks.length; i++) {
                        totalDataCount += rsBlocks[i].dataCount;
                    }
                    for (var i = 0; i < this.dataList.length; i++) {
                        var data = this.dataList[i];
                        buffer.put(data.mode, 4);
                        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber));
                        data.write(buffer);
                    }
                    if (buffer.getLengthInBits() <= totalDataCount * 8)
                        break;
                }
                this.typeNumber = typeNumber;
            }
            this.makeImpl(false, this.getBestMaskPattern());
        },

        makeImpl: function(test, maskPattern) {
            this.moduleCount = this.typeNumber * 4 + 17;
            this.modules = new Array(this.moduleCount);
            
            for (var row = 0; row < this.moduleCount; row++) {
                this.modules[row] = new Array(this.moduleCount);
                for (var col = 0; col < this.moduleCount; col++) {
                    this.modules[row][col] = null;
                }
            }
            
            this.setupPositionProbePattern(0, 0);
            this.setupPositionProbePattern(this.moduleCount - 7, 0);
            this.setupPositionProbePattern(0, this.moduleCount - 7);
            this.setupPositionAdjustPattern();
            this.setupTimingPattern();
            this.setupTypeInfo(test, maskPattern);
            
            if (this.typeNumber >= 7) {
                this.setupTypeNumber(test);
            }
            
            if (this.dataCache == null) {
                this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
            }
            
            this.mapData(this.dataCache, maskPattern);
        },

        setupPositionProbePattern: function(row, col) {
            for (var r = -1; r <= 7; r++) {
                if (row + r <= -1 || this.moduleCount <= row + r) continue;
                for (var c = -1; c <= 7; c++) {
                    if (col + c <= -1 || this.moduleCount <= col + c) continue;
                    if ((0 <= r && r <= 6 && (c == 0 || c == 6))
                            || (0 <= c && c <= 6 && (r == 0 || r == 6))
                            || (2 <= r && r <= 4 && 2 <= c && c <= 4)) {
                        this.modules[row + r][col + c] = true;
                    } else {
                        this.modules[row + r][col + c] = false;
                    }
                }
            }
        },

        getBestMaskPattern: function() {
            var minLostPoint = 0;
            var pattern = 0;
            for (var i = 0; i < 8; i++) {
                this.makeImpl(true, i);
                var lostPoint = QRUtil.getLostPoint(this);
                if (i == 0 || minLostPoint > lostPoint) {
                    minLostPoint = lostPoint;
                    pattern = i;
                }
            }
            return pattern;
        },

        setupTimingPattern: function() {
            for (var r = 8; r < this.moduleCount - 8; r++) {
                if (this.modules[r][6] != null) {
                    continue;
                }
                this.modules[r][6] = (r % 2 == 0);
            }
            for (var c = 8; c < this.moduleCount - 8; c++) {
                if (this.modules[6][c] != null) {
                    continue;
                }
                this.modules[6][c] = (c % 2 == 0);
            }
        },

        setupPositionAdjustPattern: function() {
            var pos = QRUtil.getPatternPosition(this.typeNumber);
            for (var i = 0; i < pos.length; i++) {
                for (var j = 0; j < pos.length; j++) {
                    var row = pos[i];
                    var col = pos[j];
                    if (this.modules[row][col] != null) {
                        continue;
                    }
                    for (var r = -2; r <= 2; r++) {
                        for (var c = -2; c <= 2; c++) {
                            if (r == -2 || r == 2 || c == -2 || c == 2
                                    || (r == 0 && c == 0)) {
                                this.modules[row + r][col + c] = true;
                            } else {
                                this.modules[row + r][col + c] = false;
                            }
                        }
                    }
                }
            }
        },

        setupTypeNumber: function(test) {
            var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
            for (var i = 0; i < 18; i++) {
                var mod = (!test && ((bits >> i) & 1) == 1);
                this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
            }
            for (var i = 0; i < 18; i++) {
                var mod = (!test && ((bits >> i) & 1) == 1);
                this.modules[i % 3 + this.moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
            }
        },

        setupTypeInfo: function(test, maskPattern) {
            var data = (this.errorCorrectLevel << 3) | maskPattern;
            var bits = QRUtil.getBCHTypeInfo(data);
            for (var i = 0; i < 15; i++) {
                var mod = (!test && ((bits >> i) & 1) == 1);
                if (i < 6) {
                    this.modules[i][8] = mod;
                } else if (i < 8) {
                    this.modules[i + 1][8] = mod;
                } else {
                    this.modules[this.moduleCount - 15 + i][8] = mod;
                }
            }
            for (var i = 0; i < 15; i++) {
                var mod = (!test && ((bits >> i) & 1) == 1);
                if (i < 8) {
                    this.modules[8][this.moduleCount - i - 1] = mod;
                } else if (i < 9) {
                    this.modules[8][15 - i - 1 + 1] = mod;
                } else {
                    this.modules[8][15 - i - 1] = mod;
                }
            }
            this.modules[this.moduleCount - 8][8] = (!test);
        },

        mapData: function(data, maskPattern) {
            var inc = -1;
            var row = this.moduleCount - 1;
            var bitIndex = 7;
            var byteIndex = 0;
            
            for (var col = this.moduleCount - 1; col > 0; col -= 2) {
                if (col == 6) col--;
                while (true) {
                    for (var c = 0; c < 2; c++) {
                        if (this.modules[row][col - c] == null) {
                            var dark = false;
                            if (byteIndex < data.length) {
                                dark = (((data[byteIndex] >>> bitIndex) & 1) == 1);
                            }
                            var mask = QRUtil.getMask(maskPattern, row, col - c);
                            if (mask) {
                                dark = !dark;
                            }
                            this.modules[row][col - c] = dark;
                            bitIndex--;
                            if (bitIndex == -1) {
                                byteIndex++;
                                bitIndex = 7;
                            }
                        }
                    }
                    row += inc;
                    if (row < 0 || this.moduleCount <= row) {
                        row -= inc;
                        inc = -inc;
                        break;
                    }
                }
            }
        }
    };

    QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
        var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
        var buffer = new QRBitBuffer();
        for (var i = 0; i < dataList.length; i++) {
            var data = dataList[i];
            buffer.put(data.mode, 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber));
            data.write(buffer);
        }
        var totalDataCount = 0;
        for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
        }
        if (buffer.getLengthInBits() > totalDataCount * 8) {
            throw new Error("code length overflow. ("
                + buffer.getLengthInBits()
                + ">"
                + totalDataCount * 8
                + ")");
        }
        if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
            buffer.put(0, 4);
        }
        while (buffer.getLengthInBits() % 8 != 0) {
            buffer.putBit(false);
        }
        while (true) {
            if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
            }
            buffer.put(0xEC, 8);
            if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
            }
            buffer.put(0x11, 8);
        }
        return QRCode.createBytes(buffer, rsBlocks);
    };

    QRCode.createBytes = function(buffer, rsBlocks) {
        var offset = 0;
        var maxDcCount = 0;
        var maxEcCount = 0;
        var dcdata = new Array(rsBlocks.length);
        var ecdata = new Array(rsBlocks.length);
        
        for (var r = 0; r < rsBlocks.length; r++) {
            var dcCount = rsBlocks[r].dataCount;
            var ecCount = rsBlocks[r].totalCount - dcCount;
            maxDcCount = Math.max(maxDcCount, dcCount);
            maxEcCount = Math.max(maxEcCount, ecCount);
            dcdata[r] = new Array(dcCount);
            
            for (var i = 0; i < dcdata[r].length; i++) {
                dcdata[r][i] = 0xff & buffer.buffer[i + offset];
            }
            offset += dcCount;
            
            var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
            var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);
            var modPoly = rawPoly.mod(rsPoly);
            ecdata[r] = new Array(rsPoly.getLength() - 1);
            for (var i = 0; i < ecdata[r].length; i++) {
                var modIndex = i + modPoly.getLength() - ecdata[r].length;
                ecdata[r][i] = (modIndex >= 0) ? modPoly.get(modIndex) : 0;
            }
        }
        
        var totalCodeCount = 0;
        for (var i = 0; i < rsBlocks.length; i++) {
            totalCodeCount += rsBlocks[i].totalCount;
        }
        
        var data = new Array(totalCodeCount);
        var index = 0;
        
        for (var i = 0; i < maxDcCount; i++) {
            for (var r = 0; r < rsBlocks.length; r++) {
                if (i < dcdata[r].length) {
                    data[index++] = dcdata[r][i];
                }
            }
        }
        
        for (var i = 0; i < maxEcCount; i++) {
            for (var r = 0; r < rsBlocks.length; r++) {
                if (i < ecdata[r].length) {
                    data[index++] = ecdata[r][i];
                }
            }
        }
        
        return data;
    };

    // Utility functions
    var QRUtil = {
        PATTERN_POSITION_TABLE: [
            [],
            [6, 18],
            [6, 22],
            [6, 26],
            [6, 30],
            [6, 34],
            [6, 22, 38],
            [6, 24, 42],
            [6, 26, 46],
            [6, 28, 50],
            [6, 30, 54],
            [6, 32, 58],
            [6, 34, 62],
            [6, 26, 46, 66],
            [6, 26, 48, 70],
            [6, 26, 50, 74],
            [6, 30, 54, 78],
            [6, 30, 56, 82],
            [6, 30, 58, 86],
            [6, 34, 62, 90],
            [6, 28, 50, 72, 94],
            [6, 26, 50, 74, 98],
            [6, 30, 54, 78, 102],
            [6, 28, 54, 80, 106],
            [6, 32, 58, 84, 110],
            [6, 30, 58, 86, 114],
            [6, 34, 62, 90, 118],
            [6, 26, 50, 74, 98, 122],
            [6, 30, 54, 78, 102, 126],
            [6, 26, 52, 78, 104, 130],
            [6, 30, 56, 82, 108, 134],
            [6, 34, 60, 86, 112, 138],
            [6, 30, 58, 86, 114, 142],
            [6, 34, 62, 90, 118, 146],
            [6, 30, 54, 78, 102, 126, 150],
            [6, 24, 50, 76, 102, 128, 154],
            [6, 28, 54, 80, 106, 132, 158],
            [6, 32, 58, 84, 110, 136, 162],
            [6, 26, 54, 82, 110, 138, 166],
            [6, 30, 58, 86, 114, 142, 170]
        ],

        G15: (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
        G18: (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
        G15_MASK: (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1),

        getBCHTypeInfo: function(data) {
            var d = data << 10;
            while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
                d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15)));
            }
            return ((data << 10) | d) ^ QRUtil.G15_MASK;
        },

        getBCHTypeNumber: function(data) {
            var d = data << 12;
            while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
                d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18)));
            }
            return (data << 12) | d;
        },

        getBCHDigit: function(data) {
            var digit = 0;
            while (data != 0) {
                digit++;
                data >>>= 1;
            }
            return digit;
        },

        getPatternPosition: function(typeNumber) {
            return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
        },

        getMask: function(maskPattern, i, j) {
            switch (maskPattern) {
                case 0: return (i + j) % 2 == 0;
                case 1: return i % 2 == 0;
                case 2: return j % 3 == 0;
                case 3: return (i + j) % 3 == 0;
                case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 == 0;
                case 5: return (i * j) % 2 + (i * j) % 3 == 0;
                case 6: return ((i * j) % 2 + (i * j) % 3) % 2 == 0;
                case 7: return ((i * j) % 3 + (i + j) % 2) % 2 == 0;
                default: throw new Error("bad maskPattern:" + maskPattern);
            }
        },

        getErrorCorrectPolynomial: function(errorCorrectLength) {
            var a = new QRPolynomial([1], 0);
            for (var i = 0; i < errorCorrectLength; i++) {
                a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
            }
            return a;
        },

        getLengthInBits: function(mode, type) {
            if (1 <= type && type < 10) {
                switch(mode) {
                    case MODE_8BIT_BYTE: return 8;
                    default: throw new Error("mode:" + mode);
                }
            } else if (type < 27) {
                switch(mode) {
                    case MODE_8BIT_BYTE: return 16;
                    default: throw new Error("mode:" + mode);
                }
            } else if (type < 41) {
                switch(mode) {
                    case MODE_8BIT_BYTE: return 16;
                    default: throw new Error("mode:" + mode);
                }
            } else {
                throw new Error("type:" + type);
            }
        },

        getLostPoint: function(qrCode) {
            var moduleCount = qrCode.moduleCount;
            var lostPoint = 0;
            
            for (var row = 0; row < moduleCount; row++) {
                for (var col = 0; col < moduleCount; col++) {
                    var sameCount = 0;
                    var dark = qrCode.modules[row][col];
                    for (var r = -1; r <= 1; r++) {
                        if (row + r < 0 || moduleCount <= row + r) {
                            continue;
                        }
                        for (var c = -1; c <= 1; c++) {
                            if (col + c < 0 || moduleCount <= col + c) {
                                continue;
                            }
                            if (r == 0 && c == 0) {
                                continue;
                            }
                            if (dark == qrCode.modules[row + r][col + c]) {
                                sameCount++;
                            }
                        }
                    }
                    if (sameCount > 5) {
                        lostPoint += (3 + sameCount - 5);
                    }
                }
            }
            
            for (var row = 0; row < moduleCount - 1; row++) {
                for (var col = 0; col < moduleCount - 1; col++) {
                    var count = 0;
                    if (qrCode.modules[row][col]) count++;
                    if (qrCode.modules[row + 1][col]) count++;
                    if (qrCode.modules[row][col + 1]) count++;
                    if (qrCode.modules[row + 1][col + 1]) count++;
                    if (count == 0 || count == 4) {
                        lostPoint += 3;
                    }
                }
            }
            
            for (var row = 0; row < moduleCount; row++) {
                for (var col = 0; col < moduleCount - 6; col++) {
                    if (qrCode.modules[row][col]
                            && !qrCode.modules[row][col + 1]
                            && qrCode.modules[row][col + 2]
                            && qrCode.modules[row][col + 3]
                            && qrCode.modules[row][col + 4]
                            && !qrCode.modules[row][col + 5]
                            && qrCode.modules[row][col + 6]) {
                        lostPoint += 40;
                    }
                }
            }
            
            for (var col = 0; col < moduleCount; col++) {
                for (var row = 0; row < moduleCount - 6; row++) {
                    if (qrCode.modules[row][col]
                            && !qrCode.modules[row + 1][col]
                            && qrCode.modules[row + 2][col]
                            && qrCode.modules[row + 3][col]
                            && qrCode.modules[row + 4][col]
                            && !qrCode.modules[row + 5][col]
                            && qrCode.modules[row + 6][col]) {
                        lostPoint += 40;
                    }
                }
            }
            
            var darkCount = 0;
            for (var col = 0; col < moduleCount; col++) {
                for (var row = 0; row < moduleCount; row++) {
                    if (qrCode.modules[row][col]) {
                        darkCount++;
                    }
                }
            }
            
            var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
            lostPoint += ratio * 10;
            
            return lostPoint;
        }
    };

    // Math utilities
    var QRMath = {
        glog: function(n) {
            if (n < 1) {
                throw new Error("glog(" + n + ")");
            }
            return QRMath.LOG_TABLE[n];
        },
        
        gexp: function(n) {
            while (n < 0) {
                n += 255;
            }
            while (n >= 256) {
                n -= 255;
            }
            return QRMath.EXP_TABLE[n];
        },
        
        EXP_TABLE: new Array(256),
        LOG_TABLE: new Array(256)
    };

    for (var i = 0; i < 8; i++) {
        QRMath.EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i++) {
        QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
            ^ QRMath.EXP_TABLE[i - 5]
            ^ QRMath.EXP_TABLE[i - 6]
            ^ QRMath.EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i++) {
        QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;
    }

    // Polynomial
    function QRPolynomial(num, shift) {
        if (num.length == undefined) {
            throw new Error(num.length + "/" + shift);
        }
        var offset = 0;
        while (offset < num.length && num[offset] == 0) {
            offset++;
        }
        this.num = new Array(num.length - offset + shift);
        for (var i = 0; i < num.length - offset; i++) {
            this.num[i] = num[i + offset];
        }
    }

    QRPolynomial.prototype = {
        get: function(index) {
            return this.num[index];
        },
        
        getLength: function() {
            return this.num.length;
        },
        
        multiply: function(e) {
            var num = new Array(this.getLength() + e.getLength() - 1);
            for (var i = 0; i < this.getLength(); i++) {
                for (var j = 0; j < e.getLength(); j++) {
                    num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
                }
            }
            return new QRPolynomial(num, 0);
        },
        
        mod: function(e) {
            if (this.getLength() - e.getLength() < 0) {
                return this;
            }
            var ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
            var num = new Array(this.getLength());
            for (var i = 0; i < this.getLength(); i++) {
                num[i] = this.get(i);
            }
            for (var i = 0; i < e.getLength(); i++) {
                num[i] ^= QRMath.gexp(QRMath.glog(e.get(i)) + ratio);
            }
            return new QRPolynomial(num, 0).mod(e);
        }
    };

    // RS Block
    function QRRSBlock(totalCount, dataCount) {
        this.totalCount = totalCount;
        this.dataCount = dataCount;
    }

    QRRSBlock.RS_BLOCK_TABLE = [
        [1, 26, 19],
        [1, 26, 16],
        [1, 26, 13],
        [1, 26, 9],
        [1, 44, 34],
        [1, 44, 28],
        [1, 44, 22],
        [1, 44, 16],
        [1, 70, 55],
        [1, 70, 44],
        [2, 35, 17],
        [2, 35, 13],
        [1, 100, 80],
        [2, 50, 32],
        [2, 50, 24],
        [4, 25, 9],
        [1, 134, 108],
        [2, 67, 43],
        [2, 33, 15, 2, 34, 16],
        [2, 33, 11, 2, 34, 12],
        [2, 86, 68],
        [4, 43, 27],
        [4, 43, 19],
        [4, 43, 15],
        [2, 98, 78],
        [4, 49, 31],
        [2, 32, 14, 4, 33, 15],
        [4, 39, 13, 1, 40, 14],
        [2, 121, 97],
        [2, 60, 38, 2, 61, 39],
        [4, 40, 18, 2, 41, 19],
        [4, 40, 14, 2, 41, 15],
        [2, 146, 116],
        [3, 58, 36, 2, 59, 37],
        [4, 36, 16, 4, 37, 17],
        [4, 36, 12, 4, 37, 13],
        [2, 86, 68, 2, 87, 69],
        [4, 69, 43, 1, 70, 44],
        [6, 43, 19, 2, 44, 20],
        [6, 43, 15, 2, 44, 16]
    ];

    QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
        var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
        if (rsBlock == undefined) {
            throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
        }
        var length = rsBlock.length / 3;
        var list = [];
        for (var i = 0; i < length; i++) {
            var count = rsBlock[i * 3 + 0];
            var totalCount = rsBlock[i * 3 + 1];
            var dataCount = rsBlock[i * 3 + 2];
            for (var j = 0; j < count; j++) {
                list.push(new QRRSBlock(totalCount, dataCount));
            }
        }
        return list;
    };

    QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {
        switch(errorCorrectLevel) {
            case ERROR_CORRECT_L:
                return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
            case ERROR_CORRECT_M:
                return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
            case ERROR_CORRECT_Q:
                return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
            case ERROR_CORRECT_H:
                return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
            default:
                return undefined;
        }
    };

    // Bit Buffer
    function QRBitBuffer() {
        this.buffer = [];
        this.length = 0;
    }

    QRBitBuffer.prototype = {
        get: function(index) {
            var bufIndex = Math.floor(index / 8);
            return ((this.buffer[bufIndex] >>> (7 - index % 8)) & 1) == 1;
        },
        
        put: function(num, length) {
            for (var i = 0; i < length; i++) {
                this.putBit(((num >>> (length - i - 1)) & 1) == 1);
            }
        },
        
        getLengthInBits: function() {
            return this.length;
        },
        
        putBit: function(bit) {
            var bufIndex = Math.floor(this.length / 8);
            if (this.buffer.length <= bufIndex) {
                this.buffer.push(0);
            }
            if (bit) {
                this.buffer[bufIndex] |= (0x80 >>> (this.length % 8));
            }
            this.length++;
        }
    };

    return QRCode;
})();

// Helper Functions
function hexToRGB(hex) {
    // Remove # if present
    hex = hex.replace('#', '');
    
    // Handle 3-digit hex
    if (hex.length === 3) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    
    // Convert to RGB
    if (hex.length === 6) {
        var r = parseInt(hex.substring(0, 2), 16);
        var g = parseInt(hex.substring(2, 4), 16);
        var b = parseInt(hex.substring(4, 6), 16);
        return [r, g, b];
    }
    
    return null;
}

function rgbToHex(r, g, b) {
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// Main Script
function createQRCode() {
    // Check if document is open
    if (app.documents.length == 0) {
        alert("Vui lòng mở một document trong Illustrator trước!");
        return;
    }

    var doc = app.activeDocument;

    // Create dialog
    var dialog = new Window("dialog", "QR Code Generator Pro");
    dialog.orientation = "column";
    dialog.alignChildren = "left";

    // Add input field
    var inputGroup = dialog.add("group");
    inputGroup.add("statictext", undefined, "Text/URL:");
    var inputText = inputGroup.add("edittext", undefined, "https://suctremmt.com");
    inputText.characters = 50;

    // Add error correction level dropdown
    var errorGroup = dialog.add("group");
    errorGroup.add("statictext", undefined, "Error Correction:");
    var errorDropdown = errorGroup.add("dropdownlist", undefined, ["Low (7%)", "Medium (15%)", "Quartile (25%)", "High (30%)"]);
    errorDropdown.selection = 1; // Default to Medium

    // Add size input
    var sizeGroup = dialog.add("group");
    sizeGroup.add("statictext", undefined, "Size (pixels):");
    var sizeInput = sizeGroup.add("edittext", undefined, "200");
    sizeInput.characters = 10;

    // Add style options
    var stylePanel = dialog.add("panel", undefined, "QR Code Style");
    stylePanel.orientation = "column";
    stylePanel.alignChildren = "left";
    
    var styleGroup = stylePanel.add("group");
    styleGroup.add("statictext", undefined, "Module Style:");
    var styleDropdown = styleGroup.add("dropdownlist", undefined, [
        "Classic (Square)", 
        "Rounded Squares", 
        "Circles", 
        "Dots Grid",
        "Rounded Corners",
        "Diamond",
        "Star"
    ]);
    styleDropdown.selection = 0;
    
    // Add corner radius for rounded styles
    var radiusGroup = stylePanel.add("group");
    radiusGroup.add("statictext", undefined, "Corner Radius (%):");
    var radiusInput = radiusGroup.add("edittext", undefined, "30");
    radiusInput.characters = 10;
    radiusGroup.visible = false;
    
    // Add margin option
    var marginGroup = stylePanel.add("group");
    marginGroup.add("statictext", undefined, "Quiet Zone:");
    var marginInput = marginGroup.add("edittext", undefined, "4");
    marginInput.characters = 5;
    marginGroup.add("statictext", undefined, "modules");
    
    // Show/hide radius based on style
    styleDropdown.onChange = function() {
        radiusGroup.visible = (this.selection.index === 1 || this.selection.index === 4);
    };

    // Add color options
    var colorGroup = dialog.add("panel", undefined, "Colors");
    colorGroup.orientation = "column";
    colorGroup.alignChildren = "left";

    var darkColor = [0, 0, 0]; // Default black
    var lightColor = [255, 255, 255]; // Default white
    
    // Module color with hex display
    var darkColorGroup = colorGroup.add("group");
    darkColorGroup.add("statictext", undefined, "Module Color:");
    var darkColorDisplay = darkColorGroup.add("edittext", undefined, "#000000");
    darkColorDisplay.characters = 10;
    
    // Background color with hex display  
    var lightColorGroup = colorGroup.add("group");
    lightColorGroup.add("statictext", undefined, "Background:");
    var lightColorDisplay = lightColorGroup.add("edittext", undefined, "#FFFFFF");
    lightColorDisplay.characters = 10;
    
    // Gradient option
    var gradientCheck = colorGroup.add("checkbox", undefined, "Use Gradient for Modules");
    var gradientEndGroup = colorGroup.add("group");
    gradientEndGroup.add("statictext", undefined, "Gradient End:");
    var gradientEndDisplay = gradientEndGroup.add("edittext", undefined, "#0066CC");
    gradientEndDisplay.characters = 10;
    gradientEndGroup.visible = false;
    var gradientEndColor = [0, 102, 204];
    
    gradientCheck.onClick = function() {
        gradientEndGroup.visible = this.value;
    };

    // Color picker handlers
    darkColorDisplay.onChanging = function() {
        var rgb = hexToRGB(this.text);
        if (rgb) darkColor = rgb;
    };
    
    lightColorDisplay.onChanging = function() {
        var rgb = hexToRGB(this.text);
        if (rgb) lightColor = rgb;
    };
    
    gradientEndDisplay.onChanging = function() {
        var rgb = hexToRGB(this.text);
        if (rgb) gradientEndColor = rgb;
    };
    
    // Add buttons
    var buttonGroup = dialog.add("group");
    var okButton = buttonGroup.add("button", undefined, "Generate QR Code");
    var cancelButton = buttonGroup.add("button", undefined, "Cancel");

    okButton.onClick = function() {
        var text = inputText.text;
        if (!text) {
            alert("Vui lòng nhập text hoặc URL!");
            return;
        }

        var errorCorrectLevel;
        switch(errorDropdown.selection.index) {
            case 0: errorCorrectLevel = 1; break; // L
            case 1: errorCorrectLevel = 0; break; // M
            case 2: errorCorrectLevel = 3; break; // Q
            case 3: errorCorrectLevel = 2; break; // H
            default: errorCorrectLevel = 0;
        }

        var size = parseFloat(sizeInput.text);
        if (isNaN(size) || size <= 0) {
            alert("Kích thước không hợp lệ!");
            return;
        }
        
        var margin = parseInt(marginInput.text) || 4;
        var radius = parseFloat(radiusInput.text) || 30;

        try {
            // Generate QR Code
            var qr = new QRCode(-1, errorCorrectLevel);
            qr.addData(text);
            qr.make();

            // Draw QR Code with selected style
            var styleOptions = {
                style: styleDropdown.selection.index,
                radius: radius / 100,
                margin: margin,
                useGradient: gradientCheck.value,
                gradientEndColor: gradientEndColor
            };
            
            drawStyledQRCode(qr, size, darkColor, lightColor, styleOptions);
            
            dialog.close();
        } catch (e) {
            alert("Lỗi khi tạo QR Code: " + e.toString());
        }
    };

    cancelButton.onClick = function() {
        dialog.close();
    };

    dialog.show();
}

function drawStyledQRCode(qr, size, darkColor, lightColor, options) {
    var doc = app.activeDocument;
    var moduleCount = qr.moduleCount;
    var margin = options.margin || 4;
    var totalModules = moduleCount + (margin * 2);
    var moduleSize = size / totalModules;
    var actualSize = moduleCount * moduleSize;

    // Ensure all generated QR layers live under a shared parent layer
    var containerLayerName = "QR Codes";
    var containerLayer;
    try {
        containerLayer = doc.layers.getByName(containerLayerName);
    } catch (err) {
        containerLayer = doc.layers.add();
        containerLayer.name = containerLayerName;
    }

    if (containerLayer.locked) {
        containerLayer.locked = false;
    }
    containerLayer.visible = true;

    // Create a sublayer for this QR code instance
    var qrLayer = containerLayer.layers.add();
    qrLayer.name = "QR Code - Style " + (options.style + 1);
    qrLayer.visible = true;

    // Create a group for all modules
    var qrGroup = qrLayer.groupItems.add();
    qrGroup.name = "QR Code Group";

    // Draw background with margin inside the group so it stays behind modules
    var background = qrGroup.pathItems.rectangle(0, 0, size, size);
    background.filled = true;
    background.stroked = false;
    var bgColor = new RGBColor();
    bgColor.red = lightColor[0];
    bgColor.green = lightColor[1];
    bgColor.blue = lightColor[2];
    background.fillColor = bgColor;

    // Function to check if position is part of finder pattern
    function isFinderPattern(row, col) {
        return (row < 7 && col < 7) ||  // Top-left
               (row < 7 && col >= moduleCount - 7) ||  // Top-right
               (row >= moduleCount - 7 && col < 7);  // Bottom-left
    }

    // Draw modules based on selected style
    for (var row = 0; row < moduleCount; row++) {
        for (var col = 0; col < moduleCount; col++) {
            if (qr.modules[row][col]) {
                var x = (col + margin) * moduleSize;
                var y = -(row + margin) * moduleSize;
                
                // Create color (with gradient if enabled)
                var modColor = new RGBColor();
                if (options.useGradient) {
                    var t = (row + col) / (moduleCount * 2);
                    modColor.red = Math.round(darkColor[0] + (options.gradientEndColor[0] - darkColor[0]) * t);
                    modColor.green = Math.round(darkColor[1] + (options.gradientEndColor[1] - darkColor[1]) * t);
                    modColor.blue = Math.round(darkColor[2] + (options.gradientEndColor[2] - darkColor[2]) * t);
                } else {
                    modColor.red = darkColor[0];
                    modColor.green = darkColor[1];
                    modColor.blue = darkColor[2];
                }
                
                var module;
                
                switch(options.style) {
                    case 0: // Classic Square
                        module = qrLayer.pathItems.rectangle(y, x, moduleSize, moduleSize);
                        break;
                        
                    case 1: // Rounded Squares
                        module = qrLayer.pathItems.roundedRectangle(y, x, moduleSize, moduleSize, 
                            moduleSize * options.radius, moduleSize * options.radius);
                        break;
                        
                    case 2: // Circles
                        module = qrLayer.pathItems.ellipse(y + moduleSize/2, x + moduleSize/2, 
                            moduleSize * 0.9, moduleSize * 0.9);
                        break;
                        
                    case 3: // Dots Grid
                        module = qrLayer.pathItems.ellipse(y + moduleSize/2, x + moduleSize/2, 
                            moduleSize * 0.7, moduleSize * 0.7);
                        break;
                        
                    case 4: // Rounded Corners (only outer corners)
                        if (isFinderPattern(row, col)) {
                            // Keep finder patterns square
                            module = qrLayer.pathItems.rectangle(y, x, moduleSize, moduleSize);
                        } else {
                            // Check neighbors for smart rounding
                            var hasTop = row > 0 && qr.modules[row-1][col];
                            var hasBottom = row < moduleCount-1 && qr.modules[row+1][col];
                            var hasLeft = col > 0 && qr.modules[row][col-1];
                            var hasRight = col < moduleCount-1 && qr.modules[row][col+1];
                            
                            if (!hasTop && !hasBottom && !hasLeft && !hasRight) {
                                // Isolated module - full circle
                                module = qrLayer.pathItems.ellipse(y + moduleSize/2, x + moduleSize/2, 
                                    moduleSize * 0.9, moduleSize * 0.9);
                            } else {
                                // Connected module - slight rounding
                                var cornerRadius = moduleSize * options.radius * 0.5;
                                module = qrLayer.pathItems.roundedRectangle(y, x, moduleSize, moduleSize, 
                                    cornerRadius, cornerRadius);
                            }
                        }
                        break;
                        
                    case 5: // Diamond
                        module = qrLayer.pathItems.add();
                        module.setEntirePath([
                            [x + moduleSize/2, y],
                            [x + moduleSize, y - moduleSize/2],
                            [x + moduleSize/2, y - moduleSize],
                            [x, y - moduleSize/2]
                        ]);
                        module.closed = true;
                        break;
                        
                    case 6: // Star
                        var starSize = moduleSize * 0.8;
                        var centerX = x + moduleSize/2;
                        var centerY = y - moduleSize/2;
                        module = createStar(qrLayer, centerX, centerY, starSize/2, starSize/4, 4);
                        break;
                        
                    default:
                        module = qrLayer.pathItems.rectangle(y, x, moduleSize, moduleSize);
                }
                
                if (module) {
                    module.filled = true;
                    module.stroked = false;
                    module.fillColor = modColor;
                    module.move(qrGroup, ElementPlacement.PLACEATEND);
                }
            }
        }
    }

    // Make sure the background remains at the back of the group
    background.zOrder(ZOrderMethod.SENDTOBACK);

    // Center the QR code in the artboard
    var artboard = doc.artboards[doc.artboards.getActiveArtboardIndex()];
    var artboardRect = artboard.artboardRect;
    var centerX = (artboardRect[2] + artboardRect[0]) / 2;
    var centerY = (artboardRect[3] + artboardRect[1]) / 2;
    
    qrGroup.position = [centerX - size/2, centerY + size/2];
}

// Helper function to create star shape
function createStar(layer, centerX, centerY, outerRadius, innerRadius, points) {
    var path = [];
    var angle = -Math.PI / 2;
    var step = Math.PI / points;
    
    for (var i = 0; i < points * 2; i++) {
        var radius = i % 2 === 0 ? outerRadius : innerRadius;
        var x = centerX + Math.cos(angle) * radius;
        var y = centerY + Math.sin(angle) * radius;
        path.push([x, y]);
        angle += step;
    }
    
    var star = layer.pathItems.add();
    star.setEntirePath(path);
    star.closed = true;
    
    return star;
}

// Run the script
createQRCode();
