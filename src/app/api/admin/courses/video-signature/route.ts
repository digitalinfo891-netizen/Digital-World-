import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { getCurrentUser } from "@/lib/auth";


export async function POST() {
  try {
    const user = await getCurrentUser();

    if (!user || user.isDemo || !["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json(
        { success: false, error: "Cloudinary is not configured on the server." },
        { status: 503 }
      );
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "digital-world/course-videos";
    const allowedFormats = "mp4,webm,mov,m4v";

    const signature = cloudinary.utils.api_sign_request(
      {
        timestamp,
        folder,
        allowed_formats: allowedFormats,
      },
      apiSecret
    );

    return NextResponse.json({
      success: true,
      cloudName,
      apiKey,
      timestamp,
      folder,
      allowedFormats,
      signature,
    });
  } catch (error) {
    console.error("Course video signature error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to authorize video upload." },
      { status: 500 }
    );
  }
}
