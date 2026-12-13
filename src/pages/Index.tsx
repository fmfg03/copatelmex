import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { PromoSpotSection } from "@/components/PromoSpotSection";
import { TournamentInfo } from "@/components/TournamentInfo";
import { SponsorsCarousel } from "@/components/SponsorsCarousel";
import { Categories } from "@/components/Categories";
import { NewsSection } from "@/components/NewsSection";
import { HomeNationalMedia } from "@/components/HomeNationalMedia";
import { VideoFeedSection } from "@/components/VideoFeedSection";
import { Footer } from "@/components/Footer";
import { FloatingWhatsApp } from "@/components/FloatingWhatsApp";

const Index = () => {
  return (
    <div className="min-h-screen">
      <Navbar />
      <Hero />
      <NewsSection />
      <HomeNationalMedia />
      <PromoSpotSection />
      <TournamentInfo />
      <Categories />
      <SponsorsCarousel />
      <VideoFeedSection />
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
};

export default Index;
