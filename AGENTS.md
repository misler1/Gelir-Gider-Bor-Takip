# Ana hesap ve senaryolar

Ana hesapta yapılan her teknik değişikliği senaryolarda da uygulanacak şekilde geliştir.
Finans ekranları, hesaplamalar ve işlemler iki çalışma alanında aynı kodu kullanır.
Yeni finans ekranını ortak `LedgerRoutes` içinde, yeni finans API uç noktasını ortak `ledger` yönlendiricisinde tanımla.
İstemci isteklerini ve sorgu anahtarlarını `useLedgerPath` ile çalışma alanına bağla.
Veritabanı okumalarında ve yazmalarında ana hesap ve senaryo kapsamını koru.
Değişen akışı hem ana hesapta hem senaryoda doğrula. Senaryodaki işlem ana hesabın veya başka bir senaryonun kayıtlarını değiştirmemeli.
